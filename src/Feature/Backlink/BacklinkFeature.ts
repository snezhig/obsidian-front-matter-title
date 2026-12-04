import { inject, injectable, named } from "inversify";
import ObsidianFacade from "../../Obsidian/ObsidianFacade";
import { Feature, Leaves, Plugins } from "@src/Enum";
import SI from "../../../config/inversify.types";
import LoggerInterface from "../../Components/Debug/LoggerInterface";
import { Backlink, BacklinkViewExt, MarkdownViewExt, OutgoingLink, OutgoingLinkViewExt } from "obsidian";
import ListenerRef from "../../Components/EventDispatcher/Interfaces/ListenerRef";
import { EventDispatcher } from "@src/Components/EventDispatcher/EventDispatcher";
import { AppEvents } from "@src/Types";
import AbstractFeature from "../AbstractFeature";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import FeatureService from "../FeatureService";
import SearchDomWrapperService from "../../Utils/SearchDomWrapperService";
import OutgoingLinkTitles from "./OutgoingLinkTitles";

@injectable()
export default class BacklinkFeature extends AbstractFeature<Feature> {
    private enabled = false;
    private refs: ListenerRef<keyof AppEvents>[] | never[] = [];
    private resolver: ResolverInterface;
    private dProcess: () => void = null;
    private timer: number = null;
    private outgoingTitles = new Map<OutgoingLink, OutgoingLinkTitles>();

    constructor(
        @inject(SI["facade:obsidian"])
        private facade: ObsidianFacade,
        @inject(SI.logger)
        @named("backlink")
        private logger: LoggerInterface,
        @inject(SI["event:dispatcher"])
        private dispatcher: EventDispatcher<AppEvents>,
        @inject(SI["feature:service"])
        service: FeatureService,
        @inject(SI["service:search:dom:wrapper"])
        private mutateService: SearchDomWrapperService
    ) {
        super();
        this.resolver = service.createResolver(this.getId());
        this.dProcess = () => {
            if (this.timer) {
                window.clearTimeout(this.timer);
            }
            this.timer = window.setTimeout(this.process.bind(this), 50);
        };
    }

    static getId() {
        return Feature.Backlink;
    }

    isEnabled(): boolean {
        return this.enabled;
    }

    public enable(): void {
        this.enabled =
            this.facade.isInternalPluginEnabled(Plugins.Backlink) ||
            this.facade.isInternalPluginEnabled(Plugins.OutgoingLink);
        this.logger.log(`Manager state is ${this.enabled}`);
        if (!this.enabled) {
            return;
        }
        this.refs = [
            this.dispatcher.addListener({
                name: "metadata:cache:changed",
                cb: this.dProcess.bind(this),
            }),
            this.dispatcher.addListener({
                name: "layout:change",
                cb: this.dProcess.bind(this),
            }),
        ];
        this.process();
    }

    public disable(): void {
        this.enabled = false;
        window.clearTimeout(this.timer);
        this.timer = null;
        for (const titles of this.outgoingTitles.values()) {
            titles.disable();
        }
        this.outgoingTitles.clear();
        if (this.refs.length) {
            this.refs.forEach(e => this.dispatcher.removeListener(e));
            this.refs = [];
            this.mutateService.destroyByTag(this.getId());
        }
    }

    getId(): Feature {
        return BacklinkFeature.getId();
    }

    private process(): void {
        this.logger.log("process");
        for (const view of this.facade.getViewsOfType<BacklinkViewExt>(Leaves.BL)) {
            this.wrapBacklinks(view.backlink);
        }
        for (const view of this.facade.getViewsOfType<MarkdownViewExt>(Leaves.MD)) {
            this.wrapBacklinks(view.backlinks);
        }

        const panes = new Set(
            this.facade.getViewsOfType<OutgoingLinkViewExt>(Leaves.OutgoingLink).map(view => view.outgoingLink)
        );
        for (const [pane, titles] of this.outgoingTitles) {
            if (!panes.has(pane)) {
                titles.disable();
                this.outgoingTitles.delete(pane);
            }
        }
        for (const pane of panes) {
            if (!pane?.unlinkedDom?.el || !pane.unlinkedDomInfo) {
                continue;
            }
            if (!this.outgoingTitles.has(pane)) {
                this.outgoingTitles.set(pane, new OutgoingLinkTitles(pane, this.resolver, this.facade));
            }
            this.outgoingTitles.get(pane).refresh();
        }
    }

    private wrapBacklinks(pane: Backlink): void {
        for (const dom of [pane?.backlinkDom, pane?.unlinkedDom]) {
            if (dom) {
                this.mutateService.wrapDom(dom, this.resolver, this.getId());
            }
        }
    }
}
