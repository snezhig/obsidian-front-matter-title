import { mock } from "jest-mock-extended";
import { CachedMetadata, Editor, LinkCache, MarkdownView, SectionCache, TFile, Vault } from "obsidian";
import NoteLinkFeature from "@src/Feature/NoteLink/NoteLinkFeature";
import NoteLinkApprove from "@src/Feature/NoteLink/NoteLinkApprove";
import { NoteLinkStrategy } from "@src/Feature/NoteLink/NoteLinkTypes";
import FeatureService from "@src/Feature/FeatureService";
import { FeatureConfig } from "@src/Feature/Types";
import { Feature } from "@src/Enum";
import FileNoteLinkService from "@src/Utils/FileNoteLinkService";
import { AppEvents } from "@src/Types";
import ObsidianFacade from "@src/Obsidian/ObsidianFacade";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import Event from "@src/Components/EventDispatcher/Event";
import { createEventDispatcherMock } from "../../../mocks/MockFactory";

const path = "source.md";
const title = "Cost $&";
const original = "[[target]]";
const replacement = "[[target|Cost $&]]";

function link(start: number, original = "[[target]]", dest = "target", alias = dest, line = 0, col = start): LinkCache {
    return {
        link: dest,
        original,
        displayText: alias,
        position: {
            start: { offset: start, line, col },
            end: { offset: start + original.length, line, col: col + original.length },
        },
    } as LinkCache;
}

function setup(content: string, approval = true, strategy = NoteLinkStrategy.OnlyEmpty) {
    const disk = { content };
    const vault = mock<Vault>();
    vault.process.mockImplementation(async (_file, edit) => (disk.content = edit(disk.content)));
    const file = Object.assign(new TFile(), { path, vault });
    const facade = mock<ObsidianFacade>();
    facade.getTFile.mockReturnValue(file);
    facade.getViewsOfType.mockReturnValue([]);
    facade.getFirstLinkpathDest.mockImplementation(dest => Object.assign(new TFile(), { path: dest }));
    const resolver = mock<ResolverInterface>();
    const titles: Record<string, string> = { target: title, other: "Other" };
    resolver.resolve.mockImplementation(dest => titles[dest]);
    const service = mock<FeatureService>();
    service.createResolver.mockReturnValue(resolver);
    const approve = mock<NoteLinkApprove>();
    approve.request.mockResolvedValue(true);
    const { mockEventDispatcher, callbacks } = createEventDispatcherMock<AppEvents>();
    const config: FeatureConfig<Feature.NoteLink> = {
        approval,
        strategy,
        enabled: true,
        templates: { main: "", fallback: "" },
    };
    const feature = new NoteLinkFeature(
        service,
        new FileNoteLinkService(facade),
        mockEventDispatcher,
        approve,
        facade,
        config
    );
    expect(feature.isEnabled()).toBe(false);
    feature.enable();
    expect(feature.isEnabled()).toBe(true);
    expect(service.createResolver).toHaveBeenCalledWith(Feature.NoteLink);
    const write = (event: "file:modify" | "file:create") => callbacks[event].cb(new Event(file));
    const indexed = (cache: CachedMetadata, content = disk.content) =>
        callbacks["metadata:cache:changed"].cb(new Event({ path, content, cache }));
    const index = (cache: CachedMetadata) => {
        write("file:modify");
        return indexed(cache);
    };
    const preview = () => callbacks["file:quick-preview"].cb(new Event(file));
    return { approve, index, indexed, write, preview, disk, vault, facade, file, titles, feature };
}

test.each([true, false])("Indexing an untouched note skips Note Link (approval %s)", async approval => {
    const { approve, index, indexed, disk, vault } = setup(original, approval);
    const cache = { links: [link(0)] };
    await indexed(cache);
    expect(approve.request).not.toHaveBeenCalled();
    expect(vault.process).not.toHaveBeenCalled();
    expect(disk.content).toBe(original);

    disk.content += "\nEdited";
    await index(cache);
    expect(disk.content).toBe(replacement + "\nEdited");
});

test("Processes the last save when creation and editing both precede indexing", async () => {
    const { write, indexed, disk, vault } = setup(original, false);
    write("file:create");
    write("file:modify");
    await indexed({}, "Initial text");
    await indexed({ links: [link(0)] });
    expect(disk.content).toBe(replacement);
    expect(vault.process).toHaveBeenCalledTimes(1);
});

test("Re-enabling Note Link clears the record of edited files", async () => {
    const { feature, write, indexed, vault } = setup(original, false);
    write("file:modify");
    feature.disable();
    feature.enable();
    await indexed({ links: [link(0)] });
    expect(vault.process).not.toHaveBeenCalled();
});

test("Writes only the two indexed occurrences and inserts a literal $&", async () => {
    const code = "```\n[[target]]\n```\n";
    const text = code + original + original + " [[target|manual]] [[untitled]]";
    const cache = {
        links: [
            link(code.length),
            link(code.length + original.length),
            link(text.indexOf("[[target|"), "[[target|manual]]", "target", "manual"),
            link(text.indexOf("[[untitled"), "[[untitled]]", "untitled"),
        ],
    };
    const { approve, index, disk, vault } = setup(text);
    await index(cache);
    expect(approve.request).toHaveBeenCalledWith(path, [
        { position: cache.links[0].position, original, replace: replacement },
        { position: cache.links[1].position, original, replace: replacement },
    ]);
    expect(disk.content).toBe(code + replacement + replacement + " [[target|manual]] [[untitled]]");
    await index({ links: [] });
    expect(vault.process).toHaveBeenCalledTimes(1);
});

test("Updates existing aliases in All mode without confirmation and stops after indexing the result", async () => {
    const { approve, disk, index, vault } = setup("[[target|manual]]", false, NoteLinkStrategy.All);
    await index({ links: [link(0, disk.content, "target", "manual")] });
    expect(disk.content).toBe(replacement);
    await index({ links: [link(0, replacement, "target", title)] });
    expect(vault.process).toHaveBeenCalledTimes(1);
    expect(approve.request).not.toHaveBeenCalled();
});

test.each([true, false])("Rechecks the contents inside process when approval is %s", async approval => {
    const { approve, disk, index, vault } = setup(original + "\nOld paragraph", approval);
    const edited = "[[other]]\nEdited paragraph";
    vault.process.mockImplementationOnce(async (_file, edit) => {
        disk.content = edited;
        return (disk.content = edit(disk.content));
    });
    await index({ links: [link(0)] });
    expect(disk.content).toBe(edited);
    await index({ links: [link(0, "[[other]]", "other")] });
    expect(disk.content).toBe("[[other|Other]]\nEdited paragraph");
    expect(approve.request).toHaveBeenCalledTimes(approval ? 2 : 0);
});

test("Coalesces events during approval and asks again for the remaining real link", async () => {
    // The old first offset now points to identical text inside a code block.
    const { approve, disk, index, vault } = setup("old\n[[target]]\n[[target]]\nold paragraph");
    let accept: (yes: boolean) => void;
    approve.request.mockImplementationOnce(() => new Promise(resolve => (accept = resolve)));
    const first = index({ links: [link(4), link(15)] });
    await index({ links: [link(4), link(15)] });
    const edited = "```\n[[target]]\n```\n[[target]]\nedited paragraph";
    disk.content = edited;
    const cache = { links: [link(edited.lastIndexOf(original))] };
    await index(cache);
    await index(cache);
    expect(approve.request).toHaveBeenCalledTimes(1);
    accept(true);
    await first;
    expect(approve.request).toHaveBeenCalledTimes(2);
    expect(approve.request.mock.calls[1][1]).toHaveLength(1);
    expect(vault.process).toHaveBeenCalledTimes(1);
    expect(disk.content).toBe("```\n[[target]]\n```\n[[target|Cost $&]]\nedited paragraph");
});

test("Cancellation and a repeated event leave the note untouched", async () => {
    const { approve, disk, index, vault } = setup(original);
    const cache = { links: [link(0)] };
    approve.request.mockResolvedValue(false);
    const request = index(cache);
    await index(cache);
    await request;
    await index({ links: [link(0)] });
    expect(approve.request).toHaveBeenCalledTimes(1);
    expect(vault.process).not.toHaveBeenCalled();
    expect(disk.content).toBe(original);
});

test.each(["approval", "write"])("Reports a failed %s and allows a later retry", async failure => {
    const { approve, disk, index, vault } = setup(original);
    const error = new Error(failure);
    const cache = { links: [link(0)] };
    if (failure === "approval") approve.request.mockRejectedValueOnce(error);
    else vault.process.mockRejectedValueOnce(error);
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
        await index(cache);
        expect(log).toHaveBeenCalledWith(error);
        expect(disk.content).toBe(original);
        expect(vault.process).toHaveBeenCalledTimes(failure === "approval" ? 0 : 1);
        await index(cache);
        expect(disk.content).toBe(replacement);
    } finally {
        log.mockRestore();
    }
});

test("Rejects the whole batch when a metadata range does not match the indexed link", async () => {
    const text = "[[target]] and [[other]]";
    const { disk, index } = setup(text);
    await index({ links: [link(0), link(text.indexOf("[[other]]"))] });
    expect(disk.content).toBe(text);
});

test("Declining the updated proposal preserves the concurrent edit", async () => {
    const { approve, disk, index, vault } = setup(original);
    const edited = "[[other]]\nEdited paragraph";
    approve.request.mockImplementationOnce(async () => {
        disk.content = edited;
        await index({ links: [link(0, "[[other]]", "other")] });
        return true;
    });
    approve.request.mockResolvedValueOnce(false);
    await index({ links: [link(0)] });
    expect(approve.request).toHaveBeenCalledTimes(2);
    expect(vault.process).not.toHaveBeenCalled();
    expect(disk.content).toBe(edited);
});

test("A matching slice in a new code block cannot consume approval while indexing lags", async () => {
    const { approve, disk, index } = setup("old\n[[target]]");
    const edited = "```\n[[target]]\n```\nNew paragraph with [[target]].";
    approve.request.mockImplementationOnce(async () => {
        disk.content = edited;
        return true;
    });
    await index({ links: [link(4)] });
    expect(disk.content).toBe(edited);
    await index({ links: [link(edited.lastIndexOf(original))] });
    expect(approve.request).toHaveBeenCalledTimes(2);
    expect(disk.content).toBe("```\n[[target]]\n```\nNew paragraph with [[target|Cost $&]].");
});

function openEditor(file: TFile, text: string) {
    const view = Object.assign(mock<MarkdownView>(), { lastSavedData: text });
    const editor = mock<Editor>();
    view.file = file;
    view.editor = editor;
    view.getMode.mockReturnValue("source");
    editor.getValue.mockReturnValue(text);
    return { view, editor };
}

test.each([true, false])("Updates both indexed occurrences in one editor transaction (approval %s)", async approval => {
    const prefix = "😀\r\n";
    const note = prefix + original + original;
    const { approve, index, disk, vault, facade, file } = setup(note, approval);
    const { view, editor } = openEditor(file, note.replace("\r\n", "\n"));
    const updated = "😀\n" + replacement + replacement;
    editor.transaction.mockImplementation(() => editor.getValue.mockReturnValue(updated));
    facade.getViewsOfType.mockReturnValue([view]);
    await index({
        links: [
            link(prefix.length, original, "target", "target", 1, 0),
            link(prefix.length + original.length, original, "target", "target", 1, original.length),
        ],
    });
    expect(editor.transaction).toHaveBeenCalledTimes(1);
    expect(editor.transaction).toHaveBeenCalledWith({
        changes: [
            { from: { line: 1, ch: 0 }, to: { line: 1, ch: original.length }, text: replacement },
            { from: { line: 1, ch: original.length }, to: { line: 1, ch: 2 * original.length }, text: replacement },
        ],
    });
    expect(vault.process).toHaveBeenCalledTimes(1);
    expect(disk.content).toBe(updated);
    expect(approve.request).toHaveBeenCalledTimes(approval ? 1 : 0);
});

test("Recalculates the proposal after disagreeing editors converge on the indexed text", async () => {
    const { approve, index, preview, vault, facade, file, titles } = setup(original);
    const first = openEditor(file, original);
    const second = openEditor(file, original);
    facade.getViewsOfType.mockReturnValue([first.view, second.view]);
    approve.request.mockImplementationOnce(async () => {
        second.editor.getValue.mockReturnValue("[[target|Manual]]");
        return true;
    });
    await index({ links: [link(0)] });
    expect(first.editor.transaction).not.toHaveBeenCalled();
    expect(second.editor.transaction).not.toHaveBeenCalled();
    expect(vault.process).toHaveBeenCalledTimes(1);

    preview();
    await new Promise(resolve => setImmediate(resolve));
    expect(approve.request).toHaveBeenCalledTimes(1);

    titles.target = "Updated title";
    second.editor.getValue.mockReturnValue(original);
    const trigger = jest.fn();
    Object.assign(first.view, { app: { workspace: { trigger } } });
    first.editor.transaction.mockImplementation(() =>
        first.editor.getValue.mockReturnValue("[[target|Updated title]]")
    );
    preview();
    await new Promise(resolve => setImmediate(resolve));
    expect(approve.request).toHaveBeenCalledTimes(2);
    expect(first.editor.transaction).toHaveBeenCalledTimes(1);
    expect(first.editor.transaction.mock.calls[0][0].changes[0].text).toBe("[[target|Updated title]]");
    expect(second.editor.transaction).not.toHaveBeenCalled();
    expect(trigger).toHaveBeenCalledWith("quick-preview", file, "[[target|Updated title]]");
});

test("A file opened while Vault.process is queued receives the edit in its editor", async () => {
    const { index, disk, vault, facade, file } = setup(original, false);
    const { view, editor } = openEditor(file, original);
    editor.transaction.mockImplementation(() => editor.getValue.mockReturnValue(replacement));
    vault.process.mockImplementationOnce(async (_file, edit) => {
        facade.getViewsOfType.mockReturnValue([view]);
        return (disk.content = edit(disk.content));
    });
    await index({ links: [link(0)] });
    expect(disk.content).toBe(replacement);
    expect(editor.transaction).toHaveBeenCalledTimes(1);
});

test("An external disk edit awaiting delivery to the editor invalidates approval", async () => {
    const { approve, index, disk, vault, facade, file } = setup(original);
    const { view, editor } = openEditor(file, original);
    facade.getViewsOfType.mockReturnValue([view]);
    approve.request.mockImplementationOnce(async () => {
        disk.content = "[[target|External]]";
        return true;
    });
    await index({ links: [link(0)] });
    expect(editor.transaction).not.toHaveBeenCalled();
    expect(vault.process).toHaveBeenCalledTimes(1);
    expect(disk.content).toBe("[[target|External]]");
});

test("Defers an open note when the editor has no saved merge base", async () => {
    const { approve, index, disk, facade, file } = setup(original);
    const { view, editor } = openEditor(file, original);
    view.lastSavedData = null;
    facade.getViewsOfType.mockReturnValue([view]);
    await index({ links: [link(0)] });
    expect(editor.transaction).not.toHaveBeenCalled();
    expect(approve.request).not.toHaveBeenCalled();
    expect(disk.content).toBe(original);

    facade.getViewsOfType.mockReturnValue([]);
    await index({ links: [link(0)] });
    expect(disk.content).toBe(replacement);
});

test("A failed disk write restores the previous merge base and keeps subsequent typing", async () => {
    const { index, disk, vault, facade, file } = setup(original, false);
    const { view, editor } = openEditor(file, original);
    facade.getViewsOfType.mockReturnValue([view]);
    editor.transaction.mockImplementation(() => editor.getValue.mockReturnValue(replacement));
    const manual = "[[target|Manual]]\nEdited paragraph.";
    const error = new Error("could not write file");
    vault.process.mockImplementationOnce(async (_file, edit) => {
        expect(edit(disk.content)).toBe(replacement);
        expect(view.lastSavedData).toBe(replacement);
        editor.getValue.mockReturnValue(manual);
        throw error;
    });
    const report = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
        await index({ links: [link(0)] });
        expect(report).toHaveBeenCalledWith(error);
        expect(disk.content).toBe(original);
        expect(editor.getValue()).toBe(manual);
        expect(view.lastSavedData).toBe(original);
        expect(view.requestSave).toHaveBeenCalledTimes(1);
    } finally {
        report.mockRestore();
    }
});

test.each(["See ]] appendix", "end]", "[[nested", "line\nbreak"])(
    "Skips the unrepresentable alias %j",
    async invalid => {
        const { titles, index, vault, disk } = setup(original, false, NoteLinkStrategy.All);
        titles.target = invalid;
        await index({ links: [link(0)] });
        await index({ links: [link(0)] });
        expect(vault.process).not.toHaveBeenCalled();
        expect(disk.content).toBe(original);
    }
);

test("A pipe in a title stays literal in prose and cannot introduce another table cell", async () => {
    const text = original + "\n\n| Hello | Next |\n| --- | --- |\n| " + original + " | Ready |";
    const { titles, disk, index } = setup(text, false, NoteLinkStrategy.All);
    titles.target = "One|Two";
    await index({
        links: [link(0), link(text.lastIndexOf(original))],
        sections: [
            {
                type: "table",
                position: { start: { offset: text.indexOf("| Hello") }, end: { offset: text.length } },
            } as SectionCache,
        ],
    });
    expect(disk.content).toBe("[[target|One|Two]]\n\n| Hello | Next |\n| --- | --- |\n| [[target]] | Ready |");
});
