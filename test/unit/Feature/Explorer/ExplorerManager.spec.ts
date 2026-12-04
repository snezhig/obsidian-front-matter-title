import { SettingsFeature } from "@src/Settings/SettingsType";
import { mock, mockDeep, mockReset } from "jest-mock-extended";
import { TFile, TFileExplorerItem, TFileExplorerLeaf, TFileExplorerView, TFolder } from "obsidian";
import ObsidianFacade from "@src/Obsidian/ObsidianFacade";
import { ExplorerFileItemMutator } from "@src/Feature/Explorer/ExplorerFileItemMutator";
import ExplorerManager from "../../../../src/Feature/Explorer/ExplorerManager";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import ExplorerSort from "@src/Feature/Explorer/ExplorerSort";
import EventDispatcherInterface from "@src/Components/EventDispatcher/Interfaces/EventDispatcherInterface";
import { AppEvents } from "@src/Types";
import LoggerInterface from "@src/Components/Debug/LoggerInterface";
import { Plugins } from "@src/Enum";

// Mock dependencies
const facadeMock = mock<ObsidianFacade>();
const factory = jest.fn();
const resolver = mock<ResolverInterface>();

// Mock methods and properties that will be used in the tests
facadeMock.getLeavesOfType.mockReturnValue([]);
factory.mockImplementation(() => mock<ExplorerFileItemMutator>());

describe("ExplorerManager", () => {
    let explorerManager: ExplorerManager;
    let explorerSortMock: ExplorerSort;
    let sortFactoryMock: jest.Mock<ReturnType<() => ExplorerSort | null>>;
    const dispatcherMock: EventDispatcherInterface<AppEvents> = mock<EventDispatcherInterface<AppEvents>>();
    const loggerMock: LoggerInterface = mock<LoggerInterface>();

    beforeEach(() => {
        // Reset all mocks before each test
        mockReset(facadeMock);
        mockReset(resolver);
        factory.mockClear();

        // Create an instance of the class to be tested
        facadeMock.isInternalPluginEnabled.mockImplementation((id: string) => Plugins.FileExplorer === id);
        explorerSortMock = mock<ExplorerSort>();
        sortFactoryMock = jest.fn().mockReturnValue(explorerSortMock);
        explorerManager = new ExplorerManager(
            facadeMock,
            factory,
            sortFactoryMock,
            dispatcherMock,
            loggerMock,
            mock<SettingsFeature["explorer"]>({ folderTitles: false, indexNoteName: "index.md" })
        );
        explorerManager.setResolver(resolver);
    });

    it("should start the explorer feature", () => {
        const leafMock = mock<TFileExplorerLeaf>({ view: mock<TFileExplorerView>() as any });
        facadeMock.getLeavesOfType.mockReturnValue([leafMock]);
        explorerManager.enable();

        expect(explorerManager.isEnabled()).toBe(true);
    });

    it("attaches sorting to both loaded explorers even when one is hidden", () => {
        const hidden = mock<TFileExplorerLeaf>();
        const visible = mock<TFileExplorerLeaf>();
        hidden.isVisible.mockReturnValue(false);
        hidden.view = mock<TFileExplorerView>({ fileItems: {} });
        visible.isVisible.mockReturnValue(true);
        visible.view = mock<TFileExplorerView>({ fileItems: {} });
        facadeMock.getLeavesOfType.mockReturnValue([hidden, visible]);

        explorerManager.enable();

        expect(explorerSortMock.attach).toHaveBeenCalledWith(hidden.view, null);
        expect(explorerSortMock.attach).toHaveBeenCalledWith(visible.view, null);
    });

    it("should stop the explorer feature", () => {
        const explorerViewMock = mockDeep<TFileExplorerView>();
        const explorerLeafMock = mock<TFileExplorerLeaf>({ view: explorerViewMock as any });
        facadeMock.getLeavesOfType.mockReturnValue([explorerLeafMock]);

        explorerManager.enable();
        explorerManager.disable();

        expect(explorerManager.isEnabled()).toBe(false);
    });

    it("doRefresh should update titles of all file items", async () => {
        const explorerViewMock = mock<TFileExplorerView>();
        const explorerLeafMock = mock<TFileExplorerLeaf>({ view: explorerViewMock as any });
        const fileItemMock = mock<TFileExplorerItem>();
        fileItemMock.file = new TFile();
        explorerViewMock.fileItems = { path: fileItemMock };
        facadeMock.getLeavesOfType.mockReturnValue([explorerLeafMock]);

        explorerManager.enable();
        fileItemMock.updateTitle.mockClear();
        await explorerManager.refresh();

        expect(factory).toHaveBeenCalledWith(fileItemMock, resolver, null);
        expect(fileItemMock.updateTitle).toHaveBeenCalled();
    });

    it("doUpdate should update the title of a specific file item", async () => {
        const explorerViewMock = mock<TFileExplorerView>();
        const explorerLeafMock = mock<TFileExplorerLeaf>({ view: explorerViewMock as any });
        const file = new TFile();
        const fileItemMOck = mock<TFileExplorerItem>();
        fileItemMOck.file = file;
        const secondFileItemMOck = mock<TFileExplorerItem>();
        secondFileItemMOck.file = file;
        const path = "test/path";
        explorerViewMock.fileItems = { [path]: fileItemMOck, "": secondFileItemMOck };
        facadeMock.getLeavesOfType.mockReturnValue([explorerLeafMock]);

        explorerManager.enable();
        fileItemMOck.updateTitle.mockClear();
        secondFileItemMOck.updateTitle.mockClear();
        const result = await explorerManager.update(path);

        expect(result).toBe(true);
        expect(factory).toHaveBeenCalledWith(fileItemMOck, resolver, null);
        expect(fileItemMOck.updateTitle).toHaveBeenCalled();
        expect(secondFileItemMOck.updateTitle).not.toHaveBeenCalled();
    });

    it("updates the parent of an index note even when the note has no Explorer item", async () => {
        explorerManager = new ExplorerManager(
            facadeMock,
            factory,
            sortFactoryMock,
            dispatcherMock,
            loggerMock,
            mock<SettingsFeature["explorer"]>({ folderTitles: true, indexNoteName: "overview.md" })
        );
        explorerManager.setResolver(resolver);
        const folder = mock<TFileExplorerItem>({ file: Object.assign(new TFolder(), { isRoot: () => false }) });
        const view = mock<TFileExplorerView>();
        view.fileItems = { "projects/p042": folder };
        const leaf = mock<TFileExplorerLeaf>();
        leaf.view = view;
        facadeMock.getLeavesOfType.mockReturnValue([leaf]);
        explorerManager.enable();

        folder.updateTitle.mockClear();
        expect(await explorerManager.update("projects/p042/index.md")).toBe(false);
        expect(folder.updateTitle).not.toHaveBeenCalled();
        expect(await explorerManager.update("projects/p042/overview.md")).toBe(true);
        expect(folder.updateTitle).toHaveBeenCalledTimes(1);
    });

    it("doUpdate should handle an undefined file item", async () => {
        const explorerLeafMock = mock<TFileExplorerLeaf>();
        explorerLeafMock.view = mock<TFileExplorerView>();
        explorerLeafMock.view.fileItems = {};
        const path = "test/path";
        facadeMock.getLeavesOfType.mockReturnValue([explorerLeafMock]);

        explorerManager.enable();
        const result = await explorerManager.update(path);

        expect(result).toBe(false);
    });

    it("waits for an explorer when there is no view yet", () => {
        facadeMock.getLeavesOfType.mockReturnValue([]);

        expect(() => explorerManager.enable()).not.toThrow();
        expect(explorerManager.isEnabled()).toBe(true);
        expect(explorerSortMock.attach).not.toHaveBeenCalled();
    });

    // Coverage for exceptional cases
    it("ignores a missing explorer leaf during layout restoration", () => {
        facadeMock.getLeavesOfType.mockReturnValue([null]); // No view

        expect(() => explorerManager.enable()).not.toThrow();
    });

    // Testing the restoration of titles
    it("restoreTitles should restore titles for all modified items", () => {
        const fileItemMock = mock<TFileExplorerItem>();
        const explorerViewMock = mock<TFileExplorerView>();
        explorerViewMock.fileItems = { path: fileItemMock };
        const explorerLeafMock = mock<TFileExplorerLeaf>();
        explorerLeafMock.view = explorerViewMock as any;
        const mutatorMock = mock<ExplorerFileItemMutator>();
        factory.mockReturnValueOnce(mutatorMock);
        fileItemMock.file = new TFile();

        facadeMock.getLeavesOfType.mockReturnValue([explorerLeafMock]);
        explorerManager.enable();
        fileItemMock.updateTitle.mockClear();

        explorerManager.disable();

        expect(mutatorMock.destroy).toHaveBeenCalled();
        expect(fileItemMock.updateTitle).toHaveBeenCalled();
    });
});
