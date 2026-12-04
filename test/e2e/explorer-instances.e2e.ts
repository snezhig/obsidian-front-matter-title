import { $, browser, expect } from "@wdio/globals";
import type { TFileExplorerView } from "obsidian";

const note = "202208251731.md";
const title = "Hello From Frontmatter";
const files = ["node-a.md", note, "node-z.md"];

async function snapshot(id: string) {
    return browser.executeObsidian(
        ({ app }, id, paths) => {
            const leaf = app.workspace.getLeafById(id);
            const view = leaf.view as TFileExplorerView;
            const rows = view.getSortedFolderItems(app.vault.getRoot());
            const visible = Array.from(view.containerEl.querySelectorAll<HTMLElement>(".nav-file-title")).filter(
                el => paths.includes(el.dataset.path) && el.getBoundingClientRect().height > 0
            );
            return {
                sort: view.sortOrder,
                ownRows:
                    rows.every(row => row === view.fileItems[row.file.path] && row.view === view) &&
                    visible.every(el => view.fileItems[el.dataset.path]?.selfEl === el),
                paths: rows.map(row => row.file.path).filter(path => paths.includes(path)),
                visible: visible.map(el => [el.dataset.path, el.querySelector(".nav-file-title-content").textContent]),
            };
        },
        id,
        files
    );
}

async function expectPanel(id: string, sort: string, entries: string[][]) {
    const expected = { sort, ownRows: true, paths: entries.map(([path]) => path), visible: entries };
    await browser.waitUntil(
        async () => {
            expect(await snapshot(id)).toEqual(expected);
            return true;
        },
        { timeout: 10000 }
    );
}

describe("Independent File Explorers", function () {
    it("keeps titles, rows and sort order local to each pane through detach and disable", async function () {
        await browser.executeObsidian(async ({ app }) => {
            await (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin").getDefer().awaitFeatures();
        });
        await browser.executeObsidianCommand("file-explorer:open");
        const [first, second] = await browser.executeObsidian(async ({ app }, paths) => {
            const original = app.workspace.getLeavesOfType("file-explorer")[0];
            const split = app.workspace.getLeaf("split");
            await split.setViewState({ type: "file-explorer", active: true });
            await app.workspace.revealLeaf(split);
            // Give the files distinct mtimes, with newest first in the supplied order.
            for (const [i, path] of paths.entries()) {
                const file = app.vault.getFileByPath(path);
                await app.vault.modify(file, await app.vault.read(file), { mtime: Date.UTC(2020, 0, 3 - i) });
            }
            return [original, split].map(leaf => (leaf as any).id as string);
        }, files);

        const hello = [note, title];
        const apple = ["node-z.md", "Apple Title"];
        const zebra = ["node-a.md", "Zebra Title"];
        await expectPanel(first, "alphabetical", [apple, hello, zebra]);
        await expectPanel(second, "alphabetical", [apple, hello, zebra]);

        await browser.executeObsidian(({ app }, id) => {
            (app.workspace.getLeafById(id).view as any).setSortOrder("byModifiedTime");
        }, first);
        await expectPanel(first, "byModifiedTime", [zebra, hello, apple]);
        await expectPanel(second, "alphabetical", [apple, hello, zebra]);

        await browser.executeObsidian(
            ({ app }, id, path) => {
                return (app.workspace.getLeafById(id).view as any).startRenameFile(app.vault.getFileByPath(path));
            },
            second,
            note
        );
        await expect($(".nav-file-title-content[contenteditable=true]")).toHaveText("202208251731");
        await expectPanel(first, "byModifiedTime", [zebra, hello, apple]);
        await browser.keys("Escape");
        await expectPanel(second, "alphabetical", [apple, hello, zebra]);

        await browser.executeObsidian(
            async ({ app }, id, path) => {
                app.workspace.getLeafById(id).detach();
                await app.fileManager.processFrontMatter(app.vault.getFileByPath(path), fm => {
                    fm.title = "Aardvark";
                });
            },
            first,
            note
        );
        await expectPanel(second, "alphabetical", [[note, "Aardvark"], apple, zebra]);

        await browser.executeObsidian(({ app }) => {
            (app as any).setting.open();
            (app as any).setting.openTabById("obsidian-front-matter-title-plugin");
        });
        await browser.waitUntil(() =>
            browser.executeObsidian(({ app }) => {
                const settings = (app as any).setting;
                const tab: HTMLElement = settings.activeTab.containerEl;
                const label = Array.from(tab.querySelectorAll(".setting-item-name")).find(
                    el => el.textContent.trim() === "Explorer"
                );
                const toggle = label
                    ?.closest(".setting-item")
                    ?.querySelector<HTMLElement>(".checkbox-container.is-enabled");
                if (!toggle) return false;
                toggle.click();
                settings.close();
                return true;
            })
        );
        await expectPanel(second, "alphabetical", [
            [note, "202208251731"],
            ["node-a.md", "node-a"],
            ["node-z.md", "node-z"],
        ]);
    });
});
