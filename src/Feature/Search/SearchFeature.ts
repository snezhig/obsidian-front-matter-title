import { inject, named } from "inversify";
import SI from "@config/inversify.types";
import ObsidianFacade from "@src/Obsidian/ObsidianFacade";
import LoggerInterface from "@src/Components/Debug/LoggerInterface";
import { Feature, Leaves, Plugins } from "@src/Enum";
import { SearchPluginView } from "obsidian";
import SearchDomWrapperService from "../../Utils/SearchDomWrapperService";
import AbstractFeature from "../AbstractFeature";
import FeatureService from "../FeatureService";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import EventDispatcherInterface from "@src/Components/EventDispatcher/Interfaces/EventDispatcherInterface";
import { AppEvents } from "@src/Types";
import ListenerRef from "@src/Components/EventDispatcher/Interfaces/ListenerRef";

export default class SearchManager extends AbstractFeature<Feature> {
    private refs: ListenerRef<keyof AppEvents>[] = [];
    private resolver: ResolverInterface;

    constructor(
        @inject(SI["facade:obsidian"])
        private facade: ObsidianFacade,
        @inject(SI.logger)
        @named("manager:search")
        private logger: LoggerInterface,
        @inject(SI["service:search:dom:wrapper"])
        private service: SearchDomWrapperService,
        @inject(SI["feature:service"])
        featureService: FeatureService,
        @inject(SI["event:dispatcher"])
        private dispatcher: EventDispatcherInterface<AppEvents>
    ) {
        super();
        this.resolver = featureService.createResolver(this.getId());
    }

    static getId(): Feature {
        return Feature.Search;
    }

    public disable(): void {
        this.refs.forEach(ref => this.dispatcher.removeListener(ref));
        this.refs = [];
        this.service.destroyByTag(this.getId());
    }

    public enable(): void {
        if (this.isEnabled()) {
            return;
        }
        if (!this.facade.isInternalPluginEnabled(Plugins.Search)) {
            this.logger.info(`internal plugin ${Plugins.Search} is not enabled`);
            return;
        }
        const sync = () => this.syncDoms();
        this.refs = [
            this.dispatcher.addListener({ name: "layout:change", cb: sync }),
            this.dispatcher.addListener({ name: "active:leaf:change", cb: sync }),
        ];
        sync();
    }

    private syncDoms(): void {
        const doms = new Set(
            this.facade
                .getViewsOfType<SearchPluginView>(Leaves.S)
                .map(view => view.dom)
                .filter(Boolean)
        );
        this.service.syncDoms(doms, this.resolver, this.getId());
    }

    getId(): Feature {
        return SearchManager.getId();
    }

    isEnabled(): boolean {
        return this.refs.length > 0;
    }
}
