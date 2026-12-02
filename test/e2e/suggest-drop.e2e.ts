import { browser, expect } from "@wdio/globals";

const target = "20261202.md";
const prefix = "до ";
const suffix = " после [[20261202|Старый план]]";

describe("Front Matter Title — dropping a note into the editor", function () {
    before(async function () {
        await browser.executeObsidian(async ({ app }, path) => {
            const plugin = (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin");
            await plugin.getDefer().awaitFeatures();
            const features = plugin.storage.get("features");
            features.get("noteLink").get("enabled").set(false);
            features.get("suggest").get("templates").get("main").set("drop_title");
            await app.vault.create(path, "---\ntitle: Other title\ndrop_title: План релиза\n---\n");
            await app.vault.create("untitled-drop.md", "");
            await app.vault.createBinary(
                "drop-image.png",
                Uint8Array.from(
                    atob(
                        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="
                    ),
                    c => c.charCodeAt(0)
                ).buffer
            );
            await app.vault.create("folder/receiver.md", "");
            await app.workspace.openLinkText("folder/receiver.md", "", true);
        }, target);
        await browser.waitUntil(() =>
            browser.executeObsidian(
                ({ app }, path) => app.metadataCache.getCache(path)?.frontmatter?.drop_title === "План релиза",
                target
            )
        );
    });

    async function configure({ markdown = false, insertAlias = true, suggest = true } = {}) {
        await browser.executeObsidian(
            ({ app }, options) => {
                const plugin = (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin");
                const feature = plugin.storage.get("features").get("suggest");
                feature.get("enabled").set(options.suggest);
                feature.get("insertAlias").set(options.insertAlias);
                (app.vault as any).setConfig("useMarkdownLinks", options.markdown);
                (app.vault as any).setConfig("newLinkFormat", options.markdown ? "relative" : "shortest");
            },
            { markdown, insertAlias, suggest }
        );
        await browser.executeObsidianCommand("obsidian-front-matter-title-plugin:ofmt-features-reload");
    }

    async function drop(path = target, shiftKey = false) {
        return browser.executeObsidian(
            async ({ app }, args) => {
                const editor = app.workspace.activeEditor.editor;
                editor.setValue(args.prefix + args.suffix);
                editor.setCursor(0, editor.getLine(0).length);
                editor.focus();
                await new Promise<number>(resolve => requestAnimationFrame(resolve));

                const cm = (editor as any).cm;
                const box = cm.coordsAtPos(args.prefix.length);
                const source = document.querySelector<HTMLElement>(`.nav-file-title[data-path="${args.path}"]`);
                const init = {
                    bubbles: true,
                    cancelable: true,
                    dataTransfer: new DataTransfer(),
                    shiftKey: args.shiftKey,
                    clientX: box.left,
                    clientY: (box.top + box.bottom) / 2,
                };
                source.dispatchEvent(new DragEvent("dragstart", init));
                try {
                    cm.contentDOM.dispatchEvent(new DragEvent("drop", init));
                } finally {
                    source.dispatchEvent(new DragEvent("dragend", init));
                }
                return editor.getValue();
            },
            { path, prefix, suffix, shiftKey }
        );
    }

    it("inserts one wikilink at the drop point and preserves the existing alias", async function () {
        await configure();
        expect(await drop()).toBe(prefix + "[[20261202|План релиза]]" + suffix);
    });

    it("uses the relative Markdown path from the receiving note", async function () {
        await configure({ markdown: true });
        expect(await drop()).toBe(prefix + "[План релиза](../20261202.md)" + suffix);
    });

    it("keeps the native link with alias insertion off or Suggest disabled", async function () {
        for (const options of [{ insertAlias: false }, { suggest: false }]) {
            await configure(options);
            expect(await drop()).toBe(prefix + "[[20261202]]" + suffix);
        }
    });

    it("keeps native drops for missing titles, attachments and modified drags", async function () {
        await configure();
        expect(await drop("untitled-drop.md")).toBe(prefix + "[[untitled-drop]]" + suffix);
        expect(await drop("drop-image.png")).toBe(prefix + "![[drop-image.png]]" + suffix);
        expect(await drop("board.canvas")).toBe(prefix + "![[board.canvas]]" + suffix);
        const modified = await drop(target, true);
        await configure({ suggest: false });
        expect(modified).toBe(await drop(target, true));
    });
});
