import { SettingsFeature } from "@src/Settings/SettingsType";
import { mock, MockProxy } from "jest-mock-extended";
import { TFile, TFileExplorerItem, TFileExplorerView, WorkspaceLeafExt } from "obsidian";
import ExplorerManager from "@src/Feature/Explorer/ExplorerManager";
import ExplorerSort from "@src/Feature/Explorer/ExplorerSort";
import { ExplorerFileItemMutator } from "@src/Feature/Explorer/ExplorerFileItemMutator";
import ObsidianFacade from "@src/Obsidian/ObsidianFacade";
import EventDispatcherInterface from "@src/Components/EventDispatcher/Interfaces/EventDispatcherInterface";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import LoggerInterface from "@src/Components/Debug/LoggerInterface";
import { AppEvents } from "@src/Types";

describe("Explorer layout and tree rebuilds (#294)", () => {
    let manager: ExplorerManager;
    let facade: MockProxy<ObsidianFacade>;
    let dispatcher: MockProxy<EventDispatcherInterface<AppEvents>>;
    let sort: MockProxy<ExplorerSort>;
    let sortPatch: NonNullable<ReturnType<ExplorerSort["attach"]>>;
    let resolver: MockProxy<ResolverInterface>;
    let view: TFileExplorerView;
    let factory: jest.Mock;
    let callbacks: Record<string, () => void>;
    let observer: ReturnType<typeof mockTreeObserver>;

    const item = () => {
        const result = mock<TFileExplorerItem>();
        result.file = new TFile();
        return result;
    };
    const leaf = (current: TFileExplorerView) => {
        const result = mock<WorkspaceLeafExt>();
        result.view = current;
        result.isVisible.mockReturnValue(true);
        return result;
    };
    const newView = () => {
        const result = mock<TFileExplorerView>();
        result.fileItems = { "note.md": item() };
        return result;
    };

    function mockTreeObserver(view: TFileExplorerView) {
        const observer = { observe: jest.fn(), disconnect: jest.fn() };
        let callback: MutationCallback;
        view.containerEl = {
            ownerDocument: {
                defaultView: {
                    MutationObserver: jest.fn((cb: MutationCallback) => {
                        callback = cb;
                        return observer;
                    }),
                },
            },
        } as unknown as HTMLElement;
        return {
            disconnect: observer.disconnect,
            addNode: (node: { nodeType: number; matches?: (selector: string) => boolean }) =>
                callback([{ removedNodes: [], addedNodes: [node] }] as unknown as MutationRecord[], null),
        };
    }

    beforeEach(() => {
        jest.useFakeTimers();
        facade = mock<ObsidianFacade>();
        dispatcher = mock<EventDispatcherInterface<AppEvents>>();
        sort = mock<ExplorerSort>();
        sortPatch = mock<NonNullable<ReturnType<ExplorerSort["attach"]>>>();
        sort.attach.mockReturnValue(sortPatch);
        callbacks = {};
        dispatcher.addListener.mockImplementation(({ name, cb }) => {
            callbacks[name] = () => cb(null);
            return { getName: () => name };
        });
        view = newView();
        observer = mockTreeObserver(view);
        facade.isInternalPluginEnabled.mockReturnValue(true);
        facade.getLeavesOfType.mockReturnValue([leaf(view)]);
        factory = jest.fn(() => mock<ExplorerFileItemMutator>());
        manager = new ExplorerManager(
            facade,
            factory,
            () => sort,
            dispatcher,
            mock<LoggerInterface>(),
            mock<SettingsFeature["explorer"]>({ folderTitles: false, indexNoteName: "index.md" })
        );
        resolver = mock<ResolverInterface>();
        manager.setResolver(resolver);
        manager.enable();
    });

    afterEach(() => {
        manager.disable();
        jest.clearAllTimers();
        jest.useRealTimers();
    });

    it("patches new file items after a tree redraw without a metadata event", async () => {
        await manager.refresh();
        factory.mockClear();
        const replacement = item();
        view.fileItems = { "note.md": replacement };
        observer.addNode({ nodeType: 1, matches: () => true });
        await jest.runAllTimersAsync();

        expect(factory).toHaveBeenCalledWith(replacement, resolver, null);
        expect(replacement.updateTitle).toHaveBeenCalledTimes(1);
    });

    it("ignores its own title text mutations", async () => {
        factory.mockClear();
        observer.addNode({ nodeType: 3 });
        await jest.runAllTimersAsync();
        expect(factory).not.toHaveBeenCalled();
    });

    it("releases a deleted row even when the drawer produces no DOM mutation", async () => {
        const mutator = factory.mock.results[0].value;
        delete view.fileItems["note.md"];
        callbacks["file:delete"]();
        await jest.runAllTimersAsync();
        expect(mutator.destroy).toHaveBeenCalledTimes(1);
        manager.disable();
        expect(mutator.destroy).toHaveBeenCalledTimes(1);
    });

    it("does not rerender an unchanged explorer on unrelated layout events", async () => {
        factory.mockClear();
        (view.fileItems["note.md"].updateTitle as jest.Mock).mockClear();
        callbacks["layout:change"]();
        callbacks["active:leaf:change"]();
        await jest.runAllTimersAsync();

        expect(factory).not.toHaveBeenCalled();
        expect(view.fileItems["note.md"].updateTitle).not.toHaveBeenCalled();
    });

    it("applies titles at startup with the drawer closed and keeps them after opening a note (#300)", async () => {
        manager.disable();
        factory.mockClear();
        const drawer = leaf(view);
        drawer.isVisible.mockReturnValue(false);
        facade.getLeavesOfType.mockReturnValue([drawer]);
        manager.enable();
        await manager.refresh();

        expect(factory).toHaveBeenCalledWith(view.fileItems["note.md"], resolver, null);
        const mutator = factory.mock.results[0].value;
        drawer.isVisible.mockReturnValue(true);
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();
        drawer.isVisible.mockReturnValue(false);
        callbacks["active:leaf:change"]();
        await jest.runAllTimersAsync();

        expect(mutator.destroy).not.toHaveBeenCalled();
        expect(factory).toHaveBeenCalledTimes(1);
    });

    it("keeps both hidden explorers attached when one becomes visible", async () => {
        const otherView = newView();
        const other = leaf(otherView);
        const current = leaf(view);
        other.isVisible.mockReturnValue(false);
        current.isVisible.mockReturnValue(false);
        facade.getLeavesOfType.mockReturnValue([other, current]);
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();
        expect(factory).toHaveBeenCalledWith(otherView.fileItems["note.md"], resolver, null);
        const mutators = factory.mock.results.map(result => result.value);

        other.isVisible.mockReturnValue(true);
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();
        expect(factory).toHaveBeenCalledTimes(2);
        mutators.forEach(mutator => expect(mutator.destroy).not.toHaveBeenCalled());
    });

    it("observes a second tree and removes only its patches and observer when it closes", async () => {
        const second = newView();
        const secondObserver = mockTreeObserver(second);
        const secondSort = mock<NonNullable<ReturnType<ExplorerSort["attach"]>>>();
        sort.attach.mockReturnValueOnce(secondSort);
        facade.getLeavesOfType.mockReturnValue([leaf(view), leaf(second)]);
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();

        const previousMutator = factory.mock.results[1].value;
        const replacement = item();
        second.fileItems["note.md"] = replacement;
        secondObserver.addNode({ nodeType: 1, matches: () => true });
        await jest.runAllTimersAsync();
        expect(previousMutator.destroy).toHaveBeenCalledTimes(1);
        expect(replacement.updateTitle).toHaveBeenCalledTimes(1);
        expect(view.fileItems["note.md"].updateTitle).toHaveBeenCalledTimes(1);

        facade.getLeavesOfType.mockReturnValue([leaf(view)]);
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();
        expect(secondObserver.disconnect).toHaveBeenCalledTimes(1);
        expect(secondSort.disable).toHaveBeenCalledTimes(1);
        expect(factory.mock.results[2].value.destroy).toHaveBeenCalledTimes(1);
        expect(observer.disconnect).not.toHaveBeenCalled();
        expect(sortPatch.disable).not.toHaveBeenCalled();
        expect(factory.mock.results[0].value.destroy).not.toHaveBeenCalled();
    });

    it("waits for a deferred Explorer to acquire file items", async () => {
        const deferred = leaf({} as TFileExplorerView);
        facade.getLeavesOfType.mockReturnValue([deferred]);
        sort.attach.mockClear();
        factory.mockClear();
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();
        expect(sort.attach).not.toHaveBeenCalled();

        deferred.view = view;
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();
        expect(factory).toHaveBeenCalledWith(view.fileItems["note.md"], resolver, null);
    });

    it("switches to a replacement view and restores the previous view", async () => {
        await manager.refresh();
        const previousMutator = factory.mock.results[0].value;
        const replacement = newView();
        facade.getLeavesOfType.mockReturnValue([leaf(replacement)]);
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();

        expect(previousMutator.destroy).toHaveBeenCalledTimes(1);
        expect(observer.disconnect).toHaveBeenCalled();
        expect(sortPatch.disable).toHaveBeenCalled();
        expect(sort.attach).toHaveBeenLastCalledWith(replacement, null);
        expect(factory).toHaveBeenCalledWith(replacement.fileItems["note.md"], resolver, null);
    });

    it("waits while the view is absent and reapplies titles when it returns", async () => {
        facade.getLeavesOfType.mockReturnValue([]);
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();
        expect(manager.isEnabled()).toBe(true);

        const replacement = newView();
        facade.getLeavesOfType.mockReturnValue([leaf(replacement)]);
        callbacks["active:leaf:change"]();
        await jest.runAllTimersAsync();
        expect(factory).toHaveBeenCalledWith(replacement.fileItems["note.md"], resolver, null);
    });

    it("cancels queued refreshes and disconnects subscriptions when disabled", async () => {
        factory.mockClear();
        callbacks["layout:change"]();
        manager.disable();
        callbacks["layout:change"]();
        await jest.runAllTimersAsync();

        expect(factory).not.toHaveBeenCalled();
        expect(observer.disconnect).toHaveBeenCalled();
        expect(dispatcher.removeListener).toHaveBeenCalledTimes(3);
    });
});
