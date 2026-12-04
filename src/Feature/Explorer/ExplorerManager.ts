import { TFile, TFileExplorerItem, TFileExplorerLeaf, TFileExplorerView, TFolder } from "obsidian";
import { Feature, Leaves, Plugins } from "@src/Enum";
import { inject, injectable, named } from "inversify";
import SI from "@config/inversify.types";
import ObsidianFacade from "@src/Obsidian/ObsidianFacade";
import AbstractManager from "@src/Feature/AbstractManager";
import { ExplorerFileItemMutator } from "./ExplorerFileItemMutator";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import ExplorerSort from "@src/Feature/Explorer/ExplorerSort";
import EventDispatcherInterface from "@src/Components/EventDispatcher/Interfaces/EventDispatcherInterface";
import { AppEvents } from "@src/Types";
import LoggerInterface from "@src/Components/Debug/LoggerInterface";
import ListenerRef from "@src/Components/EventDispatcher/Interfaces/ListenerRef";
import { SettingsFeature } from "@src/Settings/SettingsType";

interface ExplorerPane {
    modified: Map<TFileExplorerItem, ExplorerFileItemMutator>;
    sort: ReturnType<ExplorerSort["attach"]> | null;
    observer: MutationObserver | null;
    treeChanged: boolean;
}

@injectable()
export default class ExplorerManager extends AbstractManager {
    private readonly panes = new Map<TFileExplorerView, ExplorerPane>();
    private enabled = false;
    private readonly sort: ExplorerSort | null;
    private refs: ListenerRef<keyof AppEvents>[] = [];
    private refreshTimer: number = null;
    private readonly indexNoteName: string | null;

    constructor(
        @inject(SI["facade:obsidian"])
        private facade: ObsidianFacade,
        @inject(SI["feature:explorer:file_mutator:factory"])
        private factory: (
            item: TFileExplorerItem,
            resolver: ResolverInterface,
            indexNoteName: string | null
        ) => ExplorerFileItemMutator,
        @inject(SI["factory:feature:explorer:sort"])
        sortFactory: () => ExplorerSort | null,
        @inject(SI["event:dispatcher"])
        private dispatcher: EventDispatcherInterface<AppEvents>,
        @inject(SI["logger"])
        @named(Feature.Explorer)
        private logger: LoggerInterface,
        @inject(SI["feature:config"])
        @named(Feature.Explorer)
        config: SettingsFeature[Feature.Explorer]
    ) {
        super();
        this.sort = sortFactory();
        const name = config.indexNoteName?.trim() ?? "";
        this.indexNoteName = config.folderTitles && /^[^/\\]+\.md$/i.test(name) ? name : null;
    }

    static getId(): Feature {
        return Feature.Explorer;
    }

    getId(): Feature {
        return Feature.Explorer;
    }

    isEnabled(): boolean {
        return this.enabled;
    }

    protected doDisable() {
        this.enabled = false;
        this.refs.forEach(ref => this.dispatcher.removeListener(ref));
        this.refs = [];
        if (this.refreshTimer !== null) {
            window.clearTimeout(this.refreshTimer);
            this.refreshTimer = null;
        }
        for (const [view, pane] of this.panes) {
            this.detach(view, pane);
            if (pane.sort) view.requestSort();
        }
    }

    protected doEnable() {
        if (!this.facade.isInternalPluginEnabled(Plugins.FileExplorer)) {
            this.logger.info(`internal plugin ${Plugins.FileExplorer} is not enabled`);
            return;
        }
        this.enabled = true;
        this.refs = [
            this.dispatcher.addListener({ name: "layout:change", cb: () => this.queueRefresh() }),
            this.dispatcher.addListener({ name: "active:leaf:change", cb: () => this.queueRefresh() }),
            this.dispatcher.addListener({
                name: "file:delete",
                cb: e => {
                    if (this.indexNoteName) this.updateIndexParents([e.get().path]);
                    // Rows inside collapsed folders can disappear without a DOM mutation.
                    for (const pane of this.panes.values()) pane.treeChanged = true;
                    this.queueRefresh();
                },
            }),
        ];
        if (this.indexNoteName) {
            this.refs.push(
                this.dispatcher.addListener({
                    name: "file:rename",
                    cb: e => this.updateIndexParents([e.get().old, e.get().actual]),
                })
            );
        }
        this.refreshLayout();
    }

    protected async doRefresh(): Promise<{ [p: string]: boolean }> {
        this.syncViews();
        for (const [view, pane] of this.panes) {
            this.refreshItems(view, pane);
        }
        return {};
    }

    protected async doUpdate(path: string): Promise<boolean> {
        let updated = false;
        for (const [view, pane] of this.panes) {
            const item = view.fileItems[path];
            const parent = this.getIndexParent(path, view.fileItems);
            if (item) this.updateItem(item, pane);
            if (parent) this.updateItem(parent, pane);
            if (item || parent) {
                updated = true;
                if (pane.sort) view.requestSort();
            }
        }
        return updated;
    }

    private syncViews(): void {
        // Deferred leaves have no fileItems yet. Loaded Explorers stay active in a collapsed mobile drawer.
        const views = new Set(
            this.facade
                .getLeavesOfType<TFileExplorerLeaf>(Leaves.FE)
                .map(leaf => leaf?.view)
                .filter(view => view?.fileItems)
        );
        for (const [view, pane] of this.panes) {
            if (!views.has(view)) this.detach(view, pane);
        }
        for (const view of views) {
            if (this.panes.has(view)) continue;
            const pane: ExplorerPane = {
                modified: new Map(),
                sort: this.sort?.attach(view, this.indexNoteName),
                observer: null,
                treeChanged: true,
            };
            this.panes.set(view, pane);
            pane.observer = this.observeTree(view, pane);
        }
    }

    private detach(view: TFileExplorerView, pane: ExplorerPane): void {
        pane.observer?.disconnect();
        pane.sort?.disable();
        for (const [item, mutator] of pane.modified) {
            mutator.destroy();
            if (view.fileBeingRenamed !== item.file) item.updateTitle();
        }
        this.panes.delete(view);
    }

    private refreshItems(view: TFileExplorerView, pane: ExplorerPane, onlyNew = false): void {
        pane.treeChanged = false;
        const items = new Set(Object.values(view.fileItems));
        for (const [item, mutator] of pane.modified) {
            if (!items.has(item)) {
                mutator.destroy();
                pane.modified.delete(item);
            }
        }
        const previousSize = pane.modified.size;
        for (const item of items) {
            if (!onlyNew || !pane.modified.has(item)) this.updateItem(item, pane);
        }
        if (pane.sort && (!onlyNew || pane.modified.size !== previousSize)) view.requestSort();
    }

    private refreshLayout(): void {
        this.syncViews();
        for (const [view, pane] of this.panes) {
            if (pane.treeChanged) this.refreshItems(view, pane, true);
        }
    }

    private queueRefresh(): void {
        if (!this.enabled || this.refreshTimer !== null) return;
        this.refreshTimer = window.setTimeout(() => {
            this.refreshTimer = null;
            try {
                this.refreshLayout();
            } catch (e) {
                this.logger.log(e);
            }
        }, 0);
    }

    private observeTree(view: TFileExplorerView, pane: ExplorerPane): MutationObserver | null {
        const container = view.containerEl;
        const Observer = container?.ownerDocument?.defaultView?.MutationObserver;
        if (!Observer) {
            return null;
        }
        const observer = new Observer(records => {
            // Native tree reloads replace file items without metadata changes.
            // Ignore title text mutations from our own rendering to avoid a loop.
            if (
                records.some(record =>
                    [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].some(
                        node =>
                            node.nodeType === 1 &&
                            ((node as Element).matches(".nav-file, .nav-folder") ||
                                (node as Element).querySelector(".nav-file, .nav-folder"))
                    )
                )
            ) {
                pane.treeChanged = true;
                this.queueRefresh();
            }
        });
        observer.observe(container, { childList: true, subtree: true });
        return observer;
    }

    private getIndexParent(path: string, items: TFileExplorerView["fileItems"]): TFileExplorerItem | undefined {
        const slash = path.lastIndexOf("/");
        if (slash >= 0 && path.slice(slash + 1) === this.indexNoteName) {
            return items[path.slice(0, slash)];
        }
    }

    private updateIndexParents(paths: string[]): void {
        for (const [view, pane] of this.panes) {
            const parents = paths.map(path => this.getIndexParent(path, view.fileItems)).filter(Boolean);
            if (parents.length) {
                new Set(parents).forEach(item => this.updateItem(item, pane));
                if (pane.sort) view.requestSort();
            }
        }
    }

    private updateItem(item: TFileExplorerItem, pane: ExplorerPane): void {
        const showFolderTitle = this.indexNoteName && item.file instanceof TFolder && !item.file.isRoot();
        if (!(item.file instanceof TFile) && !showFolderTitle) {
            return;
        }
        if (!pane.modified.has(item)) {
            pane.modified.set(item, this.factory(item, this.resolver, this.indexNoteName));
        }
        item.updateTitle();
    }
}
