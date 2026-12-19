import { TFile, TFileExplorerItem, TFolder, Vault } from "obsidian";
import { mockDeep, MockProxy, mock } from "jest-mock-extended";
import { ExplorerFileItemMutator } from "@src/Feature/Explorer/ExplorerFileItemMutator";
import { ResolverInterface } from "@src/Resolver/Interfaces";

describe("ExplorerFileItemMutator", () => {
    let itemProto: Partial<TFileExplorerItem>;
    let mockItem: MockProxy<TFileExplorerItem>;
    let mockResolver: MockProxy<ResolverInterface>;
    let mutator: ExplorerFileItemMutator;

    beforeEach(() => {
        mockItem = mock<TFileExplorerItem>();
        mockItem.file = new TFile();
        mockItem.innerEl = mock<HTMLDivElement>();
        itemProto = {
            startRename: jest.fn(),
            updateTitle: jest.fn(),
        };
        Object.setPrototypeOf(mockItem, itemProto);

        mockResolver = mockDeep<ResolverInterface>();
        mutator = new ExplorerFileItemMutator(mockItem, mockResolver);
    });

    it("should override methods", () => {
        expect(mockItem.updateTitle).not.toBe(itemProto.updateTitle);
        expect(mockItem.startRename).not.toBe(itemProto.startRename);
    });

    it("should override updateTitle method", () => {
        const title = "New Title";
        const path = "/test/path";
        mockItem.file.path = path;
        mockResolver.resolve.mockReturnValue(title);

        mockItem.updateTitle();

        expect(mockResolver.resolve).toHaveBeenCalledWith(path);
        expect(itemProto.updateTitle).toHaveBeenCalled();
        expect(mockItem.innerEl.setText).toHaveBeenCalledWith(title);
    });

    it("restores the native folder name when the index disappears or its template resolves to nothing", () => {
        mutator.destroy();
        const folder = Object.assign(new TFolder(), {
            path: "projects/p042",
            name: "p042",
            isRoot: () => false,
            vault: mock<Vault>(),
        });
        const note = Object.assign(new TFile(), { path: "projects/p042/index.md" });
        mockItem.file = folder;
        itemProto.updateTitle = () => mockItem.innerEl.setText(folder.name);
        mutator = new ExplorerFileItemMutator(mockItem, mockResolver, "index.md");
        folder.vault.getFileByPath.mockReturnValue(note);
        mockResolver.resolve.mockReturnValue("Миграция биллинга");
        mockItem.updateTitle();
        expect(mockResolver.resolve).toHaveBeenCalledWith(note.path);
        expect(mockItem.innerEl.setText).toHaveBeenLastCalledWith("Миграция биллинга");

        mockResolver.resolve.mockReturnValue(null);
        mockItem.updateTitle();
        expect(mockItem.innerEl.setText).toHaveBeenLastCalledWith("p042");

        folder.vault.getFileByPath.mockReturnValue(null);
        mockResolver.resolve.mockClear();
        mockItem.updateTitle();
        expect(mockResolver.resolve).not.toHaveBeenCalled();
        expect(mockItem.innerEl.setText).toHaveBeenLastCalledWith("p042");
    });

    it("should override startRename method", () => {
        const title = "Title for Rename";
        mockItem.getTitle.mockReturnValue(title);

        mockItem.startRename();

        expect(mockItem.innerEl.setText).toHaveBeenCalledWith(title);
        expect(itemProto.startRename).toHaveBeenCalled();
    });

    it("should skip startRename when the item has no such method", () => {
        const item = Object.assign(Object.create({ updateTitle: jest.fn() }), {
            file: new TFile(),
            innerEl: mock<HTMLDivElement>(),
        }) as TFileExplorerItem;

        const itemMutator = new ExplorerFileItemMutator(item, mockResolver);

        expect(Object.hasOwn(item, "updateTitle")).toBe(true);
        expect("startRename" in item).toBe(false);
        itemMutator.destroy();
        expect(Object.hasOwn(item, "updateTitle")).toBe(false);
    });

    it("should restore original methods on destroy", () => {
        mutator.destroy();

        expect(mockItem.updateTitle).toBe(itemProto.updateTitle);
        expect(mockItem.startRename).toBe(itemProto.startRename);
        expect(Object.hasOwn(mockItem, "startRename")).toBe(false);
        expect(Object.hasOwn(mockItem, "updateTitle")).toBe(false);
    });
});
