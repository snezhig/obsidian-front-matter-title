import { browser, expect } from "@wdio/globals";

const book = "books/0042.md";
const title = "Лем — Солярис";

async function openSwitcher(query: string) {
    await browser.executeObsidianCommand("switcher:open");
    const input = browser.$(".prompt-input");
    await input.waitForDisplayed();
    await input.setValue(query);
}

async function rows() {
    return browser.execute(() =>
        Array.from(document.querySelectorAll(".prompt-results .suggestion-item"), el => ({
            title: el.querySelector(".suggestion-title")?.textContent,
            path: el.querySelector(".suggestion-note")?.textContent,
        }))
    );
}

async function waitForTitle(path: string, value: string) {
    await browser.waitUntil(() =>
        browser.executeObsidian(
            ({ app }, path, value) => app.metadataCache.getCache(path)?.frontmatter?.title === value,
            path,
            value
        )
    );
}

describe("Quick Switcher search by Suggest title", function () {
    before(async function () {
        await browser.executeObsidian(async ({ app }, path) => {
            const plugin = (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin");
            await plugin.getDefer().awaitFeatures();
            const features = plugin.storage.get("features");
            features.get("alias").get("enabled").set(false);
            features.get("suggest").get("templates").get("main").set("{{author}} — {{title}}");
            await app.vault.createFolder("books");
            await app.vault.create(path, "---\nauthor: Лем\ntitle: Солярис\naliases: [Solaris novel]\n---\n");
        }, book);
        await browser.executeObsidianCommand("obsidian-front-matter-title-plugin:ofmt-features-reload");
        await waitForTitle(book, "Солярис");
    });

    afterEach(async function () {
        await browser.keys(["Escape"]);
    });

    it("opens a composite title with Enter while Alias is off and keeps the original aliases", async function () {
        await openSwitcher(title);
        expect(await rows()).toEqual([{ title, path: "books/0042" }]);
        await browser.keys(["Enter"]);
        await browser.waitUntil(() =>
            browser.executeObsidian(({ app }, path) => app.workspace.getActiveFile()?.path === path, book)
        );
        expect(
            await browser.executeObsidian(({ app }, path) => app.metadataCache.getCache(path).frontmatter.aliases, book)
        ).toEqual(["Solaris novel"]);
        await openSwitcher("Solaris novel");
        expect(await rows()).toContainEqual({ title: "Solaris novel", path: "books/0042" });
    });

    it("shows paths for equal titles, merges a filename match and opens the selected row in a new tab", async function () {
        const duplicate = "folder/" + title;
        await browser.executeObsidian(async ({ app }, path) => {
            await app.vault.create(path, "---\nauthor: Лем\ntitle: Солярис\n---\n");
        }, duplicate + ".md");
        await waitForTitle(duplicate + ".md", "Солярис");
        await openSwitcher(title);
        const results = await rows();
        expect(results).toHaveLength(2);
        expect(results).toEqual(
            expect.arrayContaining([
                { title, path: "books/0042" },
                { title, path: duplicate },
            ])
        );
        const leaves = () => browser.executeObsidian(({ app }) => app.workspace.getLeavesOfType("markdown").length);
        const before = await leaves();
        await browser.keys(["ArrowDown"]);
        await browser.keys(["Control", "Enter"]);
        await browser.waitUntil(async () => (await leaves()) === before + 1);
        expect(await browser.executeObsidian(({ app }) => app.workspace.getActiveFile()?.path)).toBe(
            results[1].path + ".md"
        );
    });

    it("refreshes title matches after frontmatter changes, renames and deletion", async function () {
        const renamed = "books/0077.md";
        const updated = "Лем — Эдем";
        await openSwitcher(title);
        expect(await rows()).toContainEqual({ title, path: "books/0042" });
        await browser.executeObsidian(async ({ app }, path) => {
            await app.fileManager.processFrontMatter(app.vault.getFileByPath(path), fm => {
                fm.title = "Эдем";
            });
        }, book);
        await waitForTitle(book, "Эдем");
        await openSwitcher(title);
        expect((await rows()).map(row => row.path)).not.toContain("books/0042");
        await openSwitcher(updated);
        expect(await rows()).toEqual([{ title: updated, path: "books/0042" }]);
        await browser.executeObsidian(
            async ({ app }, from, to) => {
                await app.fileManager.renameFile(app.vault.getFileByPath(from), to);
            },
            book,
            renamed
        );
        await waitForTitle(renamed, "Эдем");
        await openSwitcher(updated);
        expect(await rows()).toEqual([{ title: updated, path: "books/0077" }]);
        await browser.executeObsidian(async ({ app }, path) => {
            await app.vault.delete(app.vault.getFileByPath(path));
        }, renamed);
        await openSwitcher(updated);
        expect((await rows()).map(row => row.path).filter(Boolean)).toEqual([]);
        await browser.keys(["Enter"]);
        await browser.waitUntil(() =>
            browser.executeObsidian(({ app }, name) => app.workspace.getActiveFile()?.basename === name, updated)
        );
    });

    it("finds a fallback with link alias insertion off and restores native search when Suggest is disabled", async function () {
        await browser.executeObsidian(({ app }) => {
            const plugin = (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin");
            const suggest = plugin.storage.get("features").get("suggest");
            suggest.get("templates").get("main").set("missing_property");
            suggest.get("templates").get("fallback").set("title");
            suggest.get("insertAlias").set(false);
        });
        await browser.executeObsidianCommand("obsidian-front-matter-title-plugin:ofmt-features-reload");
        await openSwitcher("Hello From Frontmatter");
        expect(await rows()).toContainEqual({ title: "Hello From Frontmatter", path: "202208251731" });
        await browser.executeObsidian(({ app }) => {
            const plugin = (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin");
            plugin.storage.get("features").get("suggest").get("enabled").set(false);
        });
        await browser.executeObsidianCommand("obsidian-front-matter-title-plugin:ofmt-features-reload");
        await openSwitcher("Hello From Frontmatter");
        expect((await rows()).map(row => row.path).filter(Boolean)).toEqual([]);
    });
});
