import EventDispatcherInterface from "../../Components/EventDispatcher/Interfaces/EventDispatcherInterface";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import { AppEvents } from "@src/Types";
import FileNoteLinkService, { NoteLink } from "@src/Utils/FileNoteLinkService";
import { Feature } from "@src/Enum";
import AbstractFeature from "../AbstractFeature";
import FeatureService from "../FeatureService";
import ListenerRef from "../../Components/EventDispatcher/Interfaces/ListenerRef";
import { inject, named } from "inversify";
import SI from "../../../config/inversify.types";
import { NoteLinkChange, NoteLinkStrategy } from "./NoteLinkTypes";
import ObsidianFacade from "../../Obsidian/ObsidianFacade";
import { TFile } from "obsidian";
import { FeatureConfig } from "../Types";
import NoteLinkApprove from "./NoteLinkApprove";

export default class NoteLinkFeature extends AbstractFeature<Feature> {
    private enabled = false;
    private resolver: ResolverInterface;
    private refs: ListenerRef<any>[] = [];
    private titles = new Map<string, string>();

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
        this.titles.clear();
        this.enabled = false;
    }

    enable(): void {
        this.refs.push(
            this.dispatcher.addListener<"metadata:cache:changed">({
                name: "metadata:cache:changed",
                cb: e => {
                    this.onCacheChanged(e.get().path).catch(console.error);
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

    /**
     * A title can be set or changed in the destination note after the link to it was written
     * (e.g. a new note is created from a link, then titled). The cache change then belongs to
     * the destination, not to the note that holds the link, so when the title of the changed
     * note differs from the one seen last time, the notes linking to it are checked as well.
     * The first title seen for a note is only recorded: it is what Obsidian reports while
     * indexing the vault, not a change.
     */
    private async onCacheChanged(path: string): Promise<void> {
        const title = this.resolver.resolve(path) ?? "";
        const previous = this.titles.get(path);
        this.titles.set(path, title);

        const targets = [path];
        if (title && previous !== undefined && previous !== title) {
            targets.push(...this.facade.getBacklinkPaths(path));
        }
        for (const target of targets) {
            await this.requestApprove(target).catch(console.error);
        }
    }

    private shouldChangeLink(link: NoteLink, destTitle: string): boolean {
        if (!destTitle || destTitle === link.alias) {
            return false;
        }
        const hasAlias = /.+\|.+/.test(link.original);
        return this.config.strategy === NoteLinkStrategy.All || !hasAlias;
    }

    private async requestApprove(path: string): Promise<void> {
        const links = this.service.getNoteLinks(path);
        const changes = [];
        for (const link of links) {
            const title = this.resolver.resolve(link.dest);

            if (this.shouldChangeLink(link, title)) {
                changes.push({
                    original: link.original,
                    replace: `[[${link.link}|${title}]]`,
                });
            }
        }
        if (changes.length === 0) {
            return;
        }

        const exec = this.config.approval ? await this.approve.request(path, changes) : true;
        if (exec) {
            await this.executeChanges(path, changes);
        }
    }

    private async executeChanges(path: string, changes: NoteLinkChange[]): Promise<void> {
        const file = this.facade.getTFile(path);
        let content = file instanceof TFile ? await this.facade.getFileContent(file) : null;
        if (!content) {
            return;
        }
        for (const { original, replace } of changes) {
            content = content.replace(original, replace);
        }
        await this.facade.modifyFile(file, content).catch(console.error);
    }
}
