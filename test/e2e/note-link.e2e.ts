import { $, browser, expect } from "@wdio/globals";

const path = "note-link-source.md";
const code = "```\n[[target]]\n```\n";
const initial = code + "[[target]] [[target]]\n\nOriginal paragraph.";
const edited = code + "[[target|Manual]] [[target]]\n\nEdited paragraph.";
const expected = code + "[[target|Manual]] [[target|Cost $&]]\n\nEdited paragraph.";

function readNote(path: string) {
    return browser.executeObsidian(({ app }, path) => app.vault.read(app.vault.getFileByPath(path)), path);
}

async function configure(approval: boolean, strategy: string) {
    await browser.executeObsidian(
        ({ app }, approval, strategy) => {
            const plugin = (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin");
            const config = plugin.storage.get("features").get("noteLink");
            config.get("approval").set(approval);
            config.get("strategy").set(strategy);
        },
        approval,
        strategy
    );
    await browser.executeObsidianCommand("obsidian-front-matter-title-plugin:ofmt-features-reload");
}

describe("Front Matter Title — Note Link", function () {
    before(async function () {
        await browser.executeObsidian(async ({ app }) => {
            const plugin = (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin");
            await plugin.getDefer().awaitFeatures();
            await app.vault.create("target.md", "---\ntitle: Cost $&\n---\n");
            await app.vault.create("file-dest.md", "---\ntitle: Resolved title\n---\n");
            await app.vault.create("bracket-dest.md", "---\ntitle: 'See ]] appendix'\n---\n");
        });
        await browser.waitUntil(() =>
            browser.executeObsidian(({ app }) =>
                ["target.md", "bracket-dest.md", "file-dest.md"].every(
                    path => app.metadataCache.getCache(path)?.frontmatter?.title
                )
            )
        );
    });

    it("leaves existing links untouched on startup and updates them after an edit", async function () {
        // The fixture enables automatic approval before the vault is first indexed.
        const source = "linker.md";
        await browser.waitUntil(() =>
            browser.executeObsidian(
                ({ app }, path) =>
                    app.metadataCache.getCache(path)?.links?.length === 2 &&
                    !!app.metadataCache.getCache("202208251731.md")?.frontmatter?.title &&
                    !!app.metadataCache.getCache("folder/sub-note.md")?.frontmatter?.title,
                source
            )
        );
        const before = await readNote(source);
        expect(before).toContain("[[202208251731]] and to [[folder/sub-note]]");

        await browser.executeObsidian(
            ({ app }, path) => app.vault.append(app.vault.getFileByPath(path), "\nEdited.\n"),
            source
        );
        const after = before
            .replace("[[202208251731]]", "[[202208251731|Hello From Frontmatter]]")
            .replace("[[folder/sub-note]]", "[[folder/sub-note|Sub Note Title]]");
        await browser.waitUntil(async () => (await readNote(source)) === after + "\nEdited.\n");
    });

    for (const dismiss of ["Cancel", "Escape", "close button", "backdrop", "window close"]) {
        it(`dismisses with ${dismiss} and can approve a later edit to the same file`, async function () {
            await configure(true, "onlyEmpty");
            const source = `dismiss-${dismiss}.md`;
            const original = "[[target]] and [[file-dest]]";
            const main = await browser.getWindowHandle();
            if (dismiss === "window close") {
                await browser.executeObsidian(async ({ app }) => {
                    const leaf = app.workspace.openPopoutLeaf();
                    await leaf.openFile(app.vault.getFileByPath("target.md"));
                    app.workspace.setActiveLeaf(leaf, { focus: true });
                    leaf.getContainer().win.focus();
                });
                await browser.waitUntil(() => browser.executeObsidian(() => activeWindow !== window));
            }
            await browser.executeObsidian(
                async ({ app }, source, original) => {
                    await app.vault.create(source, original);
                },
                source,
                original
            );
            if (dismiss === "window close") {
                const popout = await browser.waitUntil(async () =>
                    (await browser.getWindowHandles()).find(id => id !== main)
                );
                await browser.switchToWindow(popout);
            }
            const modal = $(".mod-confirmation .modal");
            await modal.waitForDisplayed();
            await expect(modal.$(".modal-title")).toHaveText(`Approve changes for ${source}`);
            const proposals = modal.$$("li");
            await expect(proposals).toBeElementsArrayOfSize(2);
            await expect(proposals[0]).toHaveText("[[target]] → [[target|Cost $&]]");
            await expect(proposals[1]).toHaveText("[[file-dest]] → [[file-dest|Resolved title]]");
            await expect(modal.$("button.mod-cta")).toHaveText("Apply");
            await expect(modal.$("button.mod-cancel")).toHaveText("Cancel");

            if (dismiss === "Cancel") await modal.$("button.mod-cancel").click();
            if (dismiss === "Escape") await browser.keys("Escape");
            if (dismiss === "close button") await modal.$(".modal-header-button").click();
            if (dismiss === "backdrop") await browser.action("pointer").move({ x: 10, y: 80 }).down().up().perform();
            if (dismiss === "window close") {
                await browser.closeWindow();
                await browser.switchToWindow(main);
            }

            await expect(modal).not.toBeDisplayed();
            expect(await readNote(source)).toBe(original);
            await browser.executeObsidian(
                ({ app }, source) => app.vault.modify(app.vault.getFileByPath(source), "Edited [[target]]"),
                source
            );
            const nextModal = $(".mod-confirmation .modal");
            await nextModal.waitForDisplayed();
            await expect(nextModal.$("li")).toHaveText("[[target]] → [[target|Cost $&]]");
            await nextModal.$("button.mod-cta").click();
            await browser.waitUntil(async () => (await readNote(source)) === "Edited [[target|Cost $&]]");
            await expect(nextModal).not.toBeDisplayed();
        });
    }

    it("asks again after a concurrent edit and preserves the code block, literal title and edited paragraph", async function () {
        await configure(true, "onlyEmpty");
        await browser.executeObsidian(
            ({ app }, path, text) => app.vault.create(path, text).then(() => true),
            path,
            initial
        );
        const modal = $(".modal:has(.modal-button-container)");
        const proposals = modal.$$("li");
        await expect(proposals).toBeElementsArrayOfSize(2);
        await browser.executeObsidian(
            ({ app }, path, text) => app.vault.modify(app.vault.getFileByPath(path), text),
            path,
            edited
        );
        await modal.$("button.mod-cta").click();
        await expect(proposals).toBeElementsArrayOfSize(1);
        await expect(proposals[0]).toHaveText("[[target]] → [[target|Cost $&]]");
        expect(await readNote(path)).toBe(edited);
        await modal.$("button.mod-cta").click();
        await browser.waitUntil(async () => (await readNote(path)) === expected);
        await expect(modal).not.toBeDisplayed();
        expect(await readNote(path)).toBe(expected);
    });

    it("preserves a background editor's unsaved alias and paragraph through autosave", async function () {
        await configure(true, "onlyEmpty");
        const source = "buffered.md";
        const original = "[[target]]\nOriginal paragraph.";
        const manual = "[[target|Manual]]\nEdited paragraph.";
        await browser.executeObsidian(
            async ({ app, obsidian }, source, original) => {
                const leaf = app.workspace.getLeaf("tab");
                await leaf.openFile(await app.vault.create(source, ""));
                await app.workspace.getLeaf("split").openFile(app.vault.getFileByPath("target.md"));
                (leaf.view as InstanceType<typeof obsidian.MarkdownView>).editor.setValue(original);
            },
            source,
            original
        );
        await $(".modal button.mod-cta").waitForDisplayed();
        const atApproval = await browser.executeObsidian(
            async ({ app, obsidian }, source, manual) => {
                const file = app.vault.getFileByPath(source);
                const view = app.workspace
                    .getLeavesOfType("markdown")
                    .map(leaf => leaf.view)
                    .find(view => view instanceof obsidian.MarkdownView && view.file === file) as InstanceType<
                    typeof obsidian.MarkdownView
                >;
                view.editor.setValue(manual);
                const disk = await app.vault.read(file);
                document.querySelector<HTMLElement>(".modal button.mod-cta").click();
                return { disk, buffer: view.editor.getValue() };
            },
            source,
            manual
        );
        expect(atApproval).toEqual({ disk: original, buffer: manual });
        await browser.waitUntil(() =>
            browser.executeObsidian(
                ({ app }, source) => app.metadataCache.getCache(source)?.links?.[0]?.displayText === "Manual",
                source
            )
        );
        const buffer = await browser.executeObsidian(({ app, obsidian }, source) => {
            const view = app.workspace
                .getLeavesOfType("markdown")
                .map(leaf => leaf.view)
                .find(view => view instanceof obsidian.MarkdownView && view.file?.path === source) as InstanceType<
                typeof obsidian.MarkdownView
            >;
            return view.editor.getValue();
        }, source);
        expect(buffer).toBe(manual);
        expect(await readNote(source)).toBe(manual);
        await expect($(".modal button.mod-cta")).not.toBeDisplayed();
    });

    for (const splits of [1, 2]) {
        it(`keeps input in the next browser task after approval with ${splits} editable view(s)`, async function () {
            await configure(true, "onlyEmpty");
            const source = `inflight-${splits}.md`;
            const original = "[[target]]\nOriginal paragraph.";
            const resolved = "[[target|Cost $&]]\nOriginal paragraph.";
            const manual = "[[target|Manual]]\nEdited paragraph.";
            await browser.executeObsidian(
                async ({ app, obsidian }, source, splits, original) => {
                    const file = await app.vault.create(source, "Initial");
                    const leaf = app.workspace.getLeaf("tab");
                    await leaf.openFile(file);
                    if (splits === 2) await app.workspace.getLeaf("split").openFile(file);
                    if (leaf.view instanceof obsidian.MarkdownView) leaf.view.editor.setValue(original);
                },
                source,
                splits,
                original
            );
            await $(".modal button.mod-cta").waitForDisplayed();

            const trace = await browser.executeObsidian(async ({ app, obsidian }, source) => {
                const file = app.vault.getFileByPath(source);
                const views = app.workspace
                    .getLeavesOfType("markdown")
                    .map(leaf => leaf.view)
                    .filter(
                        (view): view is InstanceType<typeof obsidian.MarkdownView> =>
                            view instanceof obsidian.MarkdownView && view.file === file
                    );
                const process = app.vault.process;
                const transactions = views.map(view => view.editor.transaction);
                const channel = new MessageChannel();
                try {
                    // Schedule input at the actual mutation boundary on either implementation.
                    const input = new Promise<{ before: string; after: string; route: string }>((resolve, reject) => {
                        const timeout = setTimeout(() => reject(new Error("Approval did not apply any changes")), 5000);
                        let scheduled = false;
                        const schedule = (route: string, writer = -1) => {
                            if (scheduled) return;
                            scheduled = true;
                            const editor = (views.find((_, index) => index !== writer) ?? views[writer]).editor;
                            channel.port1.onmessage = () => {
                                clearTimeout(timeout);
                                const before = editor.getValue();
                                const line = editor.getLine(0);
                                const pipe = line.indexOf("|");
                                editor.replaceRange(
                                    "|Manual",
                                    { line: 0, ch: pipe < 0 ? line.length - 2 : pipe },
                                    { line: 0, ch: line.length - 2 }
                                );
                                editor.replaceRange("Edited", { line: 1, ch: 0 }, { line: 1, ch: 8 });
                                resolve({ before, after: editor.getValue(), route });
                            };
                            channel.port2.postMessage(null);
                        };
                        views.forEach(({ editor }, index) => {
                            editor.transaction = (...args) => {
                                transactions[index].apply(editor, args);
                                schedule("editor", index);
                            };
                        });
                        app.vault.process = (target, fn, options) =>
                            process.call(
                                app.vault,
                                target,
                                (content: string) => {
                                    const next = fn(content);
                                    if (target === file && next !== content) schedule("vault");
                                    return next;
                                },
                                options
                            );
                    });
                    document.querySelector<HTMLElement>(".modal button.mod-cta").click();
                    return await input;
                } finally {
                    app.vault.process = process;
                    views.forEach(({ editor }, index) => (editor.transaction = transactions[index]));
                    channel.port1.close();
                    channel.port2.close();
                }
            }, source);
            await browser.waitUntil(async () => (await readNote(source)).includes("Edited paragraph."));
            const buffers = await browser.executeObsidian(
                ({ app, obsidian }, source) =>
                    app.workspace
                        .getLeavesOfType("markdown")
                        .flatMap(({ view }) =>
                            view instanceof obsidian.MarkdownView && view.file?.path === source
                                ? [view.editor.getValue()]
                                : []
                        ),
                source
            );
            expect({ trace, buffers, disk: await readNote(source) }).toEqual({
                trace: { before: resolved, after: manual, route: "editor" },
                buffers: Array(splits).fill(manual),
                disk: manual,
            });
        });
    }

    it("serializes another plugin's Vault.process with the approved editor transaction in both splits", async function () {
        await configure(true, "onlyEmpty");
        const source = "two-writers.md";
        const original = "[[file-dest]]\nOriginal text.";
        const resolved = "[[file-dest|Resolved title]]\nOriginal text.";
        const manual = "[[file-dest|Manual]]\nExternal text.";
        await browser.executeObsidian(
            async ({ app, obsidian }, source, original) => {
                const file = await app.vault.create(source, "Initial");
                await app.workspace.getLeaf("tab").openFile(file);
                const split = app.workspace.getLeaf("split");
                await split.openFile(file);
                if (split.view instanceof obsidian.MarkdownView) split.view.editor.setValue(original);
            },
            source,
            original
        );
        await $(".modal button.mod-cta").waitForDisplayed();

        const result = await browser.executeObsidian(
            async ({ app }, source, resolved) => {
                const file = app.vault.getFileByPath(source);
                let before: string;
                // Queue the external writer as soon as the approved text reaches the other split.
                return await new Promise<{ before: string; written: string }>((resolve, reject) => {
                    const ref = app.workspace.on("quick-preview", (changed, text) => {
                        if (changed !== file || text !== resolved) return;
                        app.workspace.offref(ref);
                        clearTimeout(timeout);
                        app.vault
                            .process(file, content => {
                                before = content;
                                return content
                                    .replace(/\[\[file-dest(?:\|[^\]]*)?\]\]/, "[[file-dest|Manual]]")
                                    .replace("Original text.", "External text.");
                            })
                            .then(written => resolve({ before, written }), reject);
                    });
                    const timeout = setTimeout(() => {
                        app.workspace.offref(ref);
                        reject(new Error("The approved editor transaction did not reach the other split"));
                    }, 5000);
                    document.querySelector<HTMLElement>(".modal button.mod-cta").click();
                });
            },
            source,
            resolved
        );
        expect(result).toEqual({ before: resolved, written: manual });
        await browser.pause(3000); // Cross the editor's two-second autosave debounce.
        const buffers = await browser.executeObsidian(
            ({ app, obsidian }, source) =>
                app.workspace
                    .getLeavesOfType("markdown")
                    .flatMap(({ view }) =>
                        view instanceof obsidian.MarkdownView && view.file?.path === source
                            ? [view.editor.getValue()]
                            : []
                    ),
            source
        );
        expect(buffers).toEqual([manual, manual]);
        expect(await readNote(source)).toBe(manual);
    });

    it("skips an unrepresentable title and renders both table cells after automatic alias updates", async function () {
        await configure(false, "all");
        const source = "table-source.md";
        const text =
            "[[bracket-dest]]\n\n| Link | Status |\n| --- | --- |\n| [[target]] | Ready |\n\n> | Link | Status |\n> | --- | --- |\n> | [[target\\|Old]] | Ready |";
        const formatted =
            "[[bracket-dest]]\n\n| Link | Status |\n| --- | --- |\n| [[target\\|Cost $&]] | Ready |\n\n> | Link | Status |\n> | --- | --- |\n> | [[target\\|Cost $&]] | Ready |";
        await browser.executeObsidian(
            async ({ app }, source, text) => {
                await app.vault.create(source, text);
            },
            source,
            text
        );
        await browser.waitUntil(() =>
            browser.executeObsidian(
                ({ app }, source) =>
                    app.metadataCache.getCache(source)?.links?.some(link => link.displayText === "Cost $&"),
                source
            )
        );
        const actual = await readNote(source);
        expect(actual).toBe(formatted);
        const cells = await browser.executeObsidian(
            async ({ app, obsidian }, source, actual) => {
                const el = document.createElement("div");
                const component = new obsidian.Component();
                component.load();
                try {
                    await obsidian.MarkdownRenderer.render(app, actual, el, source, component);
                    return Array.from(el.querySelectorAll("td"), cell => cell.textContent);
                } finally {
                    component.unload();
                }
            },
            source,
            actual
        );
        expect(cells).toEqual(["Cost $&", "Ready", "Cost $&", "Ready"]);
    });

    it("shows localized confirmation buttons in Russian", async function () {
        await browser.execute(() => localStorage.setItem("language", "ru"));
        await browser.reloadObsidian();
        await browser.executeObsidian(async ({ app }) => {
            await (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin").getDefer().awaitFeatures();
        });
        await configure(true, "onlyEmpty");
        const source = "локализация.md";
        await browser.executeObsidian(async ({ app }, source) => {
            await app.vault.create(source, "[[202208251731]]");
        }, source);
        const buttons = await browser.waitUntil(() =>
            browser.executeObsidian(() => {
                const modal = activeDocument.querySelector(".mod-confirmation .modal");
                if (!modal) return null;
                const cancel = modal.querySelector<HTMLButtonElement>("button.mod-cancel");
                const labels = [modal.querySelector("button.mod-cta").textContent, cancel.textContent];
                cancel.click();
                return labels;
            })
        );
        expect(buttons).toEqual(["Применить", "Отмена"]);
        expect(await readNote(source)).toBe("[[202208251731]]");
    });
});
