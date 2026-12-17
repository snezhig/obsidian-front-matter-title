import EventDispatcherInterface from "../../Components/EventDispatcher/Interfaces/EventDispatcherInterface";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import { AppEvents } from "@src/Types";
import FileNoteLinkService, { NoteLink } from "@src/Utils/FileNoteLinkService";
import { Feature, Leaves } from "@src/Enum";
import AbstractFeature from "../AbstractFeature";
import FeatureService from "../FeatureService";
import ListenerRef from "../../Components/EventDispatcher/Interfaces/ListenerRef";
import { inject, named } from "inversify";
import SI from "../../../config/inversify.types";
import { NoteLinkChange, NoteLinkStrategy } from "./NoteLinkTypes";
import ObsidianFacade from "../../Obsidian/ObsidianFacade";
import { MarkdownView, TAbstractFile, TFile } from "obsidian";
import { FeatureConfig } from "../Types";
import NoteLinkApprove from "./NoteLinkApprove";

type IndexedNote = AppEvents["metadata:cache:changed"];
// TextFileView uses this snapshot as the base for merging disk changes into a dirty editor.
type NoteLinkView = MarkdownView & { lastSavedData?: string | null };

export default class NoteLinkFeature extends AbstractFeature<Feature> {
    private enabled = false;
    private editedFiles = new WeakSet<TAbstractFile>();
    private pending = new Map<TFile, IndexedNote>();
    private handled = new WeakMap<TFile, string>();
    private waitingForEditors = new WeakMap<TFile, IndexedNote>();
    private resolver: ResolverInterface;
    private refs: ListenerRef<any>[] = [];

    constructor(
        @inject(SI["feature:service"])
        featureService: FeatureService,
        @inject(SI["service:note:link"])
        private service: FileNoteLinkService,
        @inject(SI["event:dispatcher"])
        private dispatcher: EventDispatcherInterface<AppEvents>,
        @inject(SI["feature:notelink:approve"])
        private approve: NoteLinkApprove,
        @inject(SI["facade:obsidian"])
        private facade: ObsidianFacade,
        @inject(SI["feature:config"])
        @named(Feature.NoteLink)
        private config: FeatureConfig<Feature.NoteLink>
    ) {
        super();
        this.resolver = featureService.createResolver(this.getId());
    }

    static getId(): Feature {
        return Feature.NoteLink;
    }

    disable(): void {
        this.refs.forEach(e => this.dispatcher.removeListener(e));
        this.refs = [];
        this.editedFiles = new WeakSet();
        this.pending.clear();
        this.pending = new Map();
        this.handled = new WeakMap();
        this.waitingForEditors = new WeakMap();
        this.enabled = false;
    }

    enable(): void {
        this.refs.push(
            this.dispatcher.addListener<"file:create">({ name: "file:create", cb: e => this.editedFiles.add(e.get()) }),
            this.dispatcher.addListener<"file:modify">({ name: "file:modify", cb: e => this.editedFiles.add(e.get()) }),
            this.dispatcher.addListener<"metadata:cache:changed">({
                name: "metadata:cache:changed",
                cb: e => this.onIndexed(e.get()).catch(console.error),
            }),
            this.dispatcher.addListener<"file:quick-preview">({
                name: "file:quick-preview",
                cb: e => {
                    const file = e.get();
                    if (this.waitingForEditors.has(file)) {
                        // Other views consume quick-preview synchronously. Inspect them after delivery.
                        queueMicrotask(() => {
                            const note = this.waitingForEditors.get(file);
                            if (note && this.facade.getTFile(note.path) === file) {
                                this.onIndexed(note).catch(console.error);
                            }
                        });
                    }
                },
            })
        );
        this.enabled = true;
    }

    getId(): Feature {
        return NoteLinkFeature.getId();
    }

    isEnabled(): boolean {
        return this.enabled;
    }

    private shouldChangeLink(link: NoteLink, destTitle: string): boolean {
        // These sequences start or terminate a wikilink, including a final ] next to the closing ]].
        if (!destTitle || destTitle === link.alias || /\[\[|\]\]|\]$|[\r\n]/.test(destTitle)) {
            return false;
        }
        const hasAlias = /.+\|.+/.test(link.original);
        return this.config.strategy === NoteLinkStrategy.All || !hasAlias;
    }

    private getChanges({ path, content, cache }: IndexedNote): NoteLinkChange[] {
        const changes: NoteLinkChange[] = [];
        const tables = (cache.sections ?? []).filter(({ type, position }) => {
            if (type === "table") {
                return true;
            }
            // Obsidian indexes the outer container of a nested table. The escaped
            // separator is also valid in ordinary wikilinks in that container.
            if (!["list", "blockquote", "callout", "footnoteDefinition"].includes(type)) {
                return false;
            }
            return /^[ >\t]*(?:\|[ \t]*:?-+:?|:?-+:?[ \t]*\|)/m.test(
                content.slice(position.start.offset, position.end.offset)
            );
        });
        for (const link of this.service.getNoteLinks(path, cache.links ?? [])) {
            const title = this.resolver.resolve(link.dest);
            if (!this.shouldChangeLink(link, title)) {
                continue;
            }
            const inTable = tables.some(
                ({ position }) =>
                    position.start.offset <= link.position.start.offset &&
                    link.position.end.offset <= position.end.offset
            );
            // An unescaped pipe in the title would itself introduce another cell.
            if (inTable && /(?:^|[^\\])(?:\\\\)*\|/.test(title)) {
                continue;
            }
            const replace = `[[${link.link}${inTable ? "\\|" : "|"}${title}]]`;
            if (replace !== link.original) {
                changes.push({
                    position: link.position,
                    original: link.original,
                    replace,
                });
            }
        }
        changes.sort((a, b) => a.position.start.offset - b.position.start.offset);
        // Offsets address the indexed file, including CRLF. Line and column address the editor.
        let cursor = 0;
        for (const {
            position: { start, end },
            original,
        } of changes) {
            if (
                start.offset < cursor ||
                end.offset > content.length ||
                content.slice(start.offset, end.offset) !== original
            ) {
                return [];
            }
            cursor = end.offset;
        }
        return changes;
    }

    private editableViews(file: TFile): NoteLinkView[] {
        return this.facade
            .getViewsOfType<NoteLinkView>(Leaves.MD)
            .filter(view => view.file === file && view.getMode() === "source");
    }

    private editorsReady(views: NoteLinkView[], content: string): boolean {
        const expected = content.replace(/\r\n/g, "\n");
        return views.every(view => typeof view.lastSavedData === "string" && view.editor.getValue() === expected);
    }

    private async onIndexed(note: IndexedNote): Promise<void> {
        const file = this.facade.getTFile(note.path);
        // Initial indexing also fires "changed". Keep the marker while enabled because
        // several saves can arrive before Obsidian finishes indexing the first one.
        if (!file || !this.editedFiles.has(file)) {
            return;
        }
        this.waitingForEditors.delete(file);
        const pending = this.pending;
        const previous = pending.get(file);
        if (previous) {
            if (previous.content !== note.content) {
                pending.set(file, note);
            }
            return;
        }
        if (this.handled.get(file) === note.content) {
            return;
        }

        const handled = this.handled;
        pending.set(file, note);
        do {
            note = pending.get(file);
            handled.delete(file);
            try {
                const changes = this.getChanges(note);
                if (!changes.length) {
                    break;
                }
                if (!this.editorsReady(this.editableViews(file), note.content)) {
                    this.waitingForEditors.set(file, note);
                    break;
                }
                // Release the snapshot when the resulting edit is indexed. Remember a
                // declined snapshot so duplicate events cannot reopen its dialog.
                handled.set(file, note.content);
                if (this.config.approval && !(await this.approve.request(note.path, changes))) {
                    break;
                }
                const current = () => pending.get(file) === note && this.facade.getTFile(note.path) === file;
                if (current()) {
                    await this.write(file, note, changes, current);
                }
            } catch (error) {
                handled.delete(file);
                console.error(error);
            }
        } while (pending.has(file) && pending.get(file) !== note);
        pending.delete(file);
    }

    private applyInEditor(views: MarkdownView[], file: TFile, changes: NoteLinkChange[]): string {
        const active = this.facade.getActiveLeaf();
        const view = views.find(view => view.leaf === active) ?? views[0];
        view.editor.transaction({
            changes: changes.map(({ position: { start, end }, replace }) => ({
                from: { line: start.line, ch: start.col },
                to: { line: end.line, ch: end.col },
                text: replace,
            })),
        });
        const updated = view.editor.getValue();
        if (views.length > 1) {
            // Publish this transaction before another split can accept input against the old buffer.
            view.app.workspace.trigger("quick-preview", file, updated);
        }
        return updated;
    }

    private async write(
        file: TFile,
        note: IndexedNote,
        changes: NoteLinkChange[],
        current: () => boolean
    ): Promise<void> {
        const previousBases = new Map<NoteLinkView, string>();
        let updated: string;
        try {
            await file.vault.process(file, content => {
                if (!current() || content !== note.content) {
                    return content;
                }
                const views = this.editableViews(file);
                if (!this.editorsReady(views, content)) {
                    this.handled.delete(file);
                    this.waitingForEditors.set(file, note);
                    return content;
                }
                if (views.length) {
                    updated = this.applyInEditor(views, file, changes);
                    for (const view of views) {
                        // Like TextFileView.save(), advance the merge base before the write is
                        // delivered. A keystroke in the next task already builds on this text.
                        previousBases.set(view, view.lastSavedData);
                        view.lastSavedData = updated;
                    }
                    return updated;
                }

                let cursor = 0;
                const parts: string[] = [];
                for (const {
                    position: { start, end },
                    replace,
                } of changes) {
                    parts.push(content.slice(cursor, start.offset), replace);
                    cursor = end.offset;
                }
                return parts.join("") + content.slice(cursor);
            });
        } catch (error) {
            for (const [view, previous] of previousBases) {
                if (view.file === file && view.lastSavedData === updated) {
                    view.lastSavedData = previous;
                    view.requestSave();
                }
            }
            throw error;
        }
    }
}
