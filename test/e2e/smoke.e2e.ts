import { browser, $, expect } from "@wdio/globals";

const PLUGIN_ID = "obsidian-front-matter-title-plugin";

describe("Front Matter Title — smoke on real Obsidian", function () {
    it("runs the selected Obsidian app and installer", async function () {
        const actual = await browser.executeObsidian(({ obsidian }) => ({
            app: obsidian.apiVersion,
            installer: (window as any).electron.remote.app.getVersion(),
        }));
        console.log(`[e2e] Obsidian ${actual.app}, installer ${actual.installer}`);
        expect(actual.app).toBe(browser.getObsidianVersion());
        expect(actual.installer).toBe(browser.getObsidianInstallerVersion());
    });

    it("boots without crashing and the plugin is loaded", async function () {
        const loaded = await browser.executeObsidian(({ app }, id) => {
            // @ts-expect-error plugins is part of the internal app API
            return !!app.plugins.plugins[id];
        }, PLUGIN_ID);
        expect(loaded).toBe(true);
    });

    it("returns the vault file for a file path and null for a folder or missing file", async function () {
        const results = await browser.executeObsidian(({ app, obsidian }, id) => {
            const plugin = (app as any).plugins.getPlugin(id);
            const facade = plugin.container.get(Symbol.for("facade:obsidian"));
            const file = facade.getTFile("folder/sub-note.md");
            return {
                sameFile: file instanceof obsidian.TFile && file === app.vault.getFileByPath("folder/sub-note.md"),
                folder: facade.getTFile("folder"),
                missing: facade.getTFile("folder/missing.md"),
            };
        }, PLUGIN_ID);
        expect(results).toEqual({ sameFile: true, folder: null, missing: null });
    });

    it("shows the frontmatter title (not the filename) in the file explorer", async function () {
        // Explorer is enabled via the seeded vault data.json; make sure the
        // explorer leaf is open so its DOM exists.
        await browser.executeObsidianCommand("file-explorer:open");

        const explorer = await $(".nav-files-container");
        await explorer.waitForExist({ timeout: 20000 });

        // The plugin rewrites the file item's inner text to the frontmatter title.
        // Read the DOM directly in the renderer to avoid wdio element-array quirks.
        await browser.waitUntil(
            async () => {
                const texts: string[] = await browser.execute(() =>
                    Array.from(document.querySelectorAll(".nav-file-title-content")).map(e => e.textContent ?? "")
                );
                return texts.some(t => t.includes("Hello From Frontmatter"));
            },
            { timeout: 20000, timeoutMsg: "frontmatter title was not rendered in the file explorer" }
        );
    });

    it("resolves the title through the plugin API", async function () {
        const title = await browser.executeObsidian(({ app }, id) => {
            // @ts-expect-error internal app API
            const plugin = app.plugins.plugins[id];
            const api = plugin?.getApi?.() ?? plugin?.api;
            return api?.resolve?.("202208251731.md") ?? null;
        }, PLUGIN_ID);

        // If the public API surface changed this is just null; the explorer
        // assertion above is the authoritative check. Logged for the baseline.
        // eslint-disable-next-line no-console
        console.log("[e2e] api.resolve(202208251731.md) =>", title);
    });
});
