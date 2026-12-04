import { mock } from "jest-mock-extended";
import ObsidianFacade from "@src/Obsidian/ObsidianFacade";
import FileNoteLinkService from "@src/Utils/FileNoteLinkService";
import { LinkCache, TFile } from "obsidian";

const facade = mock<ObsidianFacade>();
const path = "source.md";
const service = new FileNoteLinkService(facade);

test("Returns no links for a note without links", () => {
    expect(service.getNoteLinks(path, [])).toEqual([]);
});

test("Ignores Markdown links and unresolved wikilinks", () => {
    const links = [{ original: "[link](link)" }, { original: "[[missing]]", link: "missing" }] as LinkCache[];
    facade.getFirstLinkpathDest.mockReturnValue(null);
    expect(service.getNoteLinks(path, links)).toEqual([]);
    expect(facade.getFirstLinkpathDest).toHaveBeenCalledTimes(1);
    expect(facade.getFirstLinkpathDest).toHaveBeenCalledWith("missing", path);
});

test("Keeps the offsets and alias from the indexed wikilink", () => {
    const link = {
        original: "[[note|alias]]",
        link: "note",
        displayText: "alias",
        position: { start: { offset: 2 }, end: { offset: 16 } },
    } as LinkCache;
    const dest = Object.assign(new TFile(), { path: "folder/note.md" });
    facade.getFirstLinkpathDest.mockReturnValue(dest);
    expect(service.getNoteLinks(path, [link])).toEqual([
        { position: link.position, original: link.original, link: "note", dest: dest.path, alias: "alias" },
    ]);
});
