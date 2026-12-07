import { mock } from "jest-mock-extended";
import NoteLinkFeature from "../../../../src/Feature/NoteLink/NoteLinkFeature";
import FeatureService from "../../../../src/Feature/FeatureService";
import FileNoteLinkService, { NoteLink } from "../../../../src/Utils/FileNoteLinkService";
import { AppEvents } from "../../../../src/Types";
import ObsidianFacade from "../../../../src/Obsidian/ObsidianFacade";
import { FeatureConfig } from "../../../../src/Feature/Types";
import { Feature } from "../../../../src/Enum";
import { NoteLinkStrategy } from "../../../../src/Feature/NoteLink/NoteLinkTypes";
import { createEventDispatcherMock } from "../../../mocks/MockFactory";
import NoteLinkApprove from "../../../../src/Feature/NoteLink/NoteLinkApprove";
import { ResolverInterface } from "../../../../src/Resolver/Interfaces";
import { CachedMetadata, TFile } from "obsidian";
import Event from "../../../../src/Components/EventDispatcher/Event";

const mockResolver = mock<ResolverInterface>();
const mockFeatureService = mock<FeatureService>();
mockFeatureService.createResolver.mockReturnValueOnce(mockResolver);
const { mockEventDispatcher, callbacks } = createEventDispatcherMock<AppEvents>();
const mockService = mock<FileNoteLinkService>();
const mockApprove = mock<NoteLinkApprove>();
const mockFacade = mock<ObsidianFacade>();
const config: FeatureConfig<Feature.NoteLink> = {
    approval: true,
    strategy: NoteLinkStrategy.OnlyEmpty,
    enabled: true,
    templates: { main: "", fallback: "" },
};

const feature = new NoteLinkFeature(
    mockFeatureService,
    mockService,
    mockEventDispatcher,
    mockApprove,
    mockFacade,
    config
);

test("Should create resolver in construct", () => {
    expect(mockFeatureService.createResolver).toHaveBeenCalledTimes(1);
    expect(mockFeatureService.createResolver).toHaveBeenCalledWith(Feature.NoteLink);
});

test("Should be disabled by default", () => expect(feature.isEnabled()).toBeFalsy());

test("Should bind listeners and be enabled", () => {
    feature.enable();
    expect(mockEventDispatcher.addListener).toHaveBeenCalledTimes(1);
    expect(mockEventDispatcher.addListener).toHaveBeenCalledWith({
        name: "metadata:cache:changed",
        cb: callbacks["metadata:cache:changed"].cb,
    });
    expect(feature.isEnabled()).toBeTruthy();
});

beforeEach(() => {
    mockFacade.getBacklinkPaths.mockReset();
    mockFacade.getBacklinkPaths.mockReturnValue([]);
});

test("Should request changes and execute them", async () => {
    const path = "/foo/bar/path";
    const links: Record<string, NoteLink> = {
        foo: { alias: "foo-alias", dest: "foo", link: "foo-link", original: "[[foo-link|foo-alias]]" },
        bar: { alias: "", dest: "bar", link: "bar-link", original: "[[bar-link]]" },
        baz: { alias: "", dest: "baz", link: "baz-link", original: "[[baz-link]]" },
    };
    const mockFile = new TFile();
    const content = "some text [[bar-link]] some suffix";
    const expectedContent = "some text [[bar-link|bar-resolved]] some suffix";

    mockResolver.resolve.mockImplementation(path => (path === "baz" ? null : `${path}-resolved`));
    mockService.getNoteLinks.mockReturnValueOnce(Object.values(links));
    mockApprove.request.mockResolvedValue(true);
    mockFacade.getTFile.mockReturnValueOnce(mockFile);
    mockFacade.getFileContent.mockResolvedValueOnce(content);
    mockFacade.modifyFile.mockResolvedValueOnce();

    callbacks["metadata:cache:changed"].cb(new Event({ path, cache: mock<CachedMetadata>() }));
    // The listener starts the work but no longer returns its promise, so give the
    // chain a turn to settle before asserting.
    await new Promise(resolve => setImmediate(resolve));
    expect(mockService.getNoteLinks).toHaveBeenCalledWith(path);
    expect(mockApprove.request).toHaveBeenCalledWith(path, [
        { original: links.bar.original, replace: `[[${links.bar.link}|bar-resolved]]` },
    ]);
    expect(mockFacade.getTFile).toHaveBeenCalledWith(path);
    expect(mockFacade.getFileContent).toHaveBeenCalledWith(mockFile);
    expect(mockFacade.modifyFile).toHaveBeenCalledWith(mockFile, expectedContent);
});

test("Reports a rejected approval request without writing the file", async () => {
    const error = new Error("approval unavailable");
    mockService.getNoteLinks.mockReturnValueOnce([
        { alias: "", dest: "bar", link: "bar-link", original: "[[bar-link]]" },
    ]);
    mockApprove.request.mockRejectedValueOnce(error);
    mockFacade.modifyFile.mockClear();
    const spy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
        callbacks["metadata:cache:changed"].cb(new Event({ path: "note.md", cache: mock<CachedMetadata>() }));
        await new Promise(resolve => setImmediate(resolve));
        expect(spy).toHaveBeenCalledWith(error);
        expect(mockFacade.modifyFile).not.toHaveBeenCalled();
    } finally {
        spy.mockRestore();
    }
});

describe("title changes of the changed note", () => {
    const fire = async (path: string) => {
        callbacks["metadata:cache:changed"].cb(new Event({ path, cache: mock<CachedMetadata>() }));
        await new Promise(resolve => setImmediate(resolve));
    };
    const titles: Record<string, string | null> = {};
    const link = (dest: string): NoteLink => ({ alias: "", dest, link: "id", original: "[[id]]" });

    beforeEach(() => {
        for (const key of Object.keys(titles)) {
            delete titles[key];
        }
        mockResolver.resolve.mockImplementation(path => titles[path] ?? null);
        mockService.getNoteLinks.mockReset();
        mockService.getNoteLinks.mockReturnValue([]);
    });

    test("Checks notes linking to a note once its title is set", async () => {
        const dest = "new-note.md";
        const source = "source.md";
        const mockFile = new TFile();
        mockApprove.request.mockResolvedValue(true);
        mockFacade.getTFile.mockReturnValue(mockFile);
        mockFacade.getFileContent.mockResolvedValueOnce("see [[id]]");
        mockFacade.modifyFile.mockClear();
        mockFacade.modifyFile.mockResolvedValueOnce();
        mockFacade.getBacklinkPaths.mockReturnValue([source]);
        mockService.getNoteLinks.mockImplementation(path => (path === source ? [link(dest)] : []));

        await fire(dest); // note created without a title
        expect(mockFacade.getBacklinkPaths).not.toHaveBeenCalled();

        titles[dest] = "Claims data discrepancies";
        await fire(dest);

        expect(mockFacade.getBacklinkPaths).toHaveBeenCalledWith(dest);
        expect(mockApprove.request).toHaveBeenCalledWith(source, [
            { original: "[[id]]", replace: "[[id|Claims data discrepancies]]" },
        ]);
        expect(mockFacade.modifyFile).toHaveBeenCalledWith(mockFile, "see [[id|Claims data discrepancies]]");
    });

    test("Does not look up backlinks when the title is unchanged or first seen", async () => {
        titles["seen.md"] = "Seen";
        await fire("seen.md");
        await fire("seen.md");
        expect(mockFacade.getBacklinkPaths).not.toHaveBeenCalled();
    });

    test("Does not look up backlinks when the title is removed", async () => {
        titles["gone.md"] = "Gone";
        await fire("gone.md");
        titles["gone.md"] = null;
        await fire("gone.md");
        expect(mockFacade.getBacklinkPaths).not.toHaveBeenCalled();
    });

    test("Keeps checking the remaining notes when one of them fails", async () => {
        const error = new Error("boom");
        const spy = jest.spyOn(console, "error").mockImplementation(() => undefined);
        titles["dest.md"] = "";
        await fire("dest.md");
        titles["dest.md"] = "Dest";
        mockFacade.getBacklinkPaths.mockReturnValue(["a.md", "b.md"]);
        mockService.getNoteLinks.mockImplementation(path => {
            if (path === "a.md") {
                throw error;
            }
            return [];
        });
        try {
            await fire("dest.md");
            expect(spy).toHaveBeenCalledWith(error);
            expect(mockService.getNoteLinks).toHaveBeenCalledWith("b.md");
        } finally {
            spy.mockRestore();
        }
    });
});
