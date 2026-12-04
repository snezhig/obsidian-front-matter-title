import { mock } from "jest-mock-extended";
import { SearchDOM, SearchPluginView } from "obsidian";
import ObsidianFacade from "@src/Obsidian/ObsidianFacade";
import LoggerInterface from "@src/Components/Debug/LoggerInterface";
import { EventDispatcher } from "@src/Components/EventDispatcher/EventDispatcher";
import { Feature, Plugins } from "@src/Enum";
import SearchFeature from "@src/Feature/Search/SearchFeature";
import FeatureService from "@src/Feature/FeatureService";
import SearchDomWrapperService from "@src/Utils/SearchDomWrapperService";
import { AppEvents } from "@src/Types";

function searchView() {
    const addResult = jest.fn();
    const dom: SearchDOM = { el: mock<HTMLDivElement>(), addResult, resultDomLookup: new Map() };
    const view = mock<SearchPluginView>();
    view.dom = dom;
    return { dom, addResult, view };
}

describe("Search feature", () => {
    const facade = mock<ObsidianFacade>();
    const logger = mock<LoggerInterface>();
    const dispatcher = new EventDispatcher<AppEvents>(logger);
    const service = new SearchDomWrapperService(logger);
    const feature = new SearchFeature(facade, logger, service, mock<FeatureService>(), dispatcher);

    afterEach(() => {
        feature.disable();
        jest.clearAllMocks();
    });

    test("leaves Search disabled when the core plugin is off", () => {
        facade.isInternalPluginEnabled.mockReturnValue(false);
        feature.enable();
        expect(facade.isInternalPluginEnabled).toHaveBeenCalledWith(Plugins.Search);
        expect(feature.isEnabled()).toBe(false);
        expect(facade.getViewsOfType).not.toHaveBeenCalled();
    });

    test("wraps loaded panels once and removes their handlers on close and disable", () => {
        const first = searchView();
        const second = searchView();
        // A deferred Search view has no result DOM until the sidebar opens.
        facade.getViewsOfType.mockReturnValue([{ dom: undefined } as SearchPluginView]);
        facade.isInternalPluginEnabled.mockReturnValue(true);
        feature.enable();
        feature.enable();
        expect(feature.getId()).toBe(Feature.Search);
        expect(feature.isEnabled()).toBe(true);

        facade.getViewsOfType.mockReturnValue([first.view, second.view]);
        dispatcher.dispatch("layout:change", undefined);
        const firstHandler = first.dom.addResult;
        const secondHandler = second.dom.addResult;
        expect(firstHandler).not.toBe(first.addResult);
        expect(secondHandler).not.toBe(second.addResult);
        dispatcher.dispatch("active:leaf:change", undefined);
        expect(first.dom.addResult).toBe(firstHandler);
        expect(second.dom.addResult).toBe(secondHandler);

        facade.getViewsOfType.mockReturnValue([second.view]);
        dispatcher.dispatch("layout:change", undefined);
        expect(first.dom.addResult).toBe(first.addResult);
        expect(second.dom.addResult).toBe(secondHandler);

        feature.disable();
        expect(second.dom.addResult).toBe(second.addResult);
        expect(feature.isEnabled()).toBe(false);
        facade.getViewsOfType.mockClear();
        dispatcher.dispatch("active:leaf:change", undefined);
        dispatcher.dispatch("layout:change", undefined);
        expect(facade.getViewsOfType).not.toHaveBeenCalled();
    });
});
