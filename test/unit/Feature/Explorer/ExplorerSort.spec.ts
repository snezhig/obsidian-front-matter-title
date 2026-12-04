import { mock } from "jest-mock-extended";
import { TFile, TFileExplorerItem, TFileExplorerView, TFolder } from "obsidian";
import LoggerInterface from "@src/Components/Debug/LoggerInterface";
import ExplorerSort from "@src/Feature/Explorer/ExplorerSort";
import FeatureService from "@src/Feature/FeatureService";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import FunctionReplacer from "@src/Utils/FunctionReplacer";

it("patches only the receiving explorer and restores inherited and own sort methods independently", () => {
    const file = Object.assign(new TFile(), { path: "note.md" });
    const folder = Object.assign(new TFolder(), { children: [file] });
    const native = jest.fn(function (this: TFileExplorerView, parent: TFolder) {
        return parent.children.map(child => this.fileItems[child.path]);
    });
    const proto = { getSortedFolderItems: native };
    function view(order: string): TFileExplorerView {
        return Object.assign(Object.create(proto), {
            sortOrder: order,
            fileItems: { [file.path]: mock<TFileExplorerItem>({ file }) },
        });
    }
    const first = view("byModifiedTime");
    const second = view("alphabetical");
    const ownSort = jest.fn();
    second.getSortedFolderItems = ownSort;
    const service = mock<FeatureService>();
    service.createResolver.mockReturnValue(mock<ResolverInterface>());
    const sort = new ExplorerSort(mock<LoggerInterface>(), service, FunctionReplacer.tryCreate);
    const firstPatch = sort.attach(first, null);
    const secondPatch = sort.attach(second, null);

    expect(proto.getSortedFolderItems).toBe(native);
    const lateSort = jest.fn(function (this: TFileExplorerView, parent: TFolder) {
        return native.call(this, parent);
    });
    proto.getSortedFolderItems = lateSort;
    expect(first.getSortedFolderItems(folder)[0]).toBe(first.fileItems[file.path]);
    expect(lateSort.mock.contexts).toEqual([first]);
    expect(lateSort).toHaveBeenCalledWith(folder);
    expect(native.mock.contexts).toEqual([first]);
    expect(second.getSortedFolderItems(folder)[0]).toBe(second.fileItems[file.path]);
    expect(ownSort).not.toHaveBeenCalled();

    firstPatch.disable();
    expect(Object.hasOwn(first, "getSortedFolderItems")).toBe(false);
    expect(first.getSortedFolderItems).toBe(lateSort);
    expect(second.getSortedFolderItems(folder)[0]).toBe(second.fileItems[file.path]);

    second.sortOrder = "byModifiedTime";
    second.getSortedFolderItems(folder);
    expect(ownSort.mock.contexts).toEqual([second]);
    expect(ownSort).toHaveBeenCalledWith(folder);
    expect(lateSort).toHaveBeenCalledTimes(1);
    secondPatch.disable();
    expect(second.getSortedFolderItems).toBe(ownSort);
});
