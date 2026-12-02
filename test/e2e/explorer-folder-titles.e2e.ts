import { browser, expect } from "@wdio/globals";

const folder = "projects/p042";
const sibling = "projects/p043";
const index = folder + "/index.md";

async function configure(changes: { enabled?: boolean; filename?: string; template?: string; sort?: boolean }) {
    await browser.executeObsidian(({ app }) => {
        (app as any).setting.open();
        (app as any).setting.openTabById("obsidian-front-matter-title-plugin");
    });
    await browser.waitUntil(() =>
        browser.executeObsidian(({ app }) =>
            Array.from(
                (app as any).setting.activeTab.containerEl.querySelectorAll(
                    ".setting-item-name"
                ) as NodeListOf<HTMLElement>
            ).some(el => el.textContent.trim() === "Explorer")
        )
    );
    return browser.executeObsidian(({ app, obsidian }, options) => {
        const settings = (app as any).setting;
        function row(container: HTMLElement, name: string) {
            return Array.from(container.querySelectorAll(".setting-item")).find(
                el => el.querySelector(".setting-item-name")?.textContent.trim() === name
            );
        }
        let modal: InstanceType<typeof obsidian.Modal>;
        const original = obsidian.Modal.prototype.open;
        obsidian.Modal.prototype.open = function () {
            modal = this;
            return original.call(this);
        };
        try {
            row(settings.activeTab.containerEl, "Explorer").querySelector("button").click();
        } finally {
            obsidian.Modal.prototype.open = original;
        }
        const toggle = row(modal.contentEl, "Folder titles from index notes").querySelector<HTMLElement>(
            ".checkbox-container"
        );
        const filename = row(modal.contentEl, "Index note filename").querySelector("input");
        const previous = { enabled: toggle.classList.contains("is-enabled"), filename: filename.value };
        if (options.enabled !== undefined && options.enabled !== previous.enabled) toggle.click();
        if (options.sort !== undefined) {
            const sort = row(modal.contentEl, "Sort").querySelector<HTMLElement>(".checkbox-container");
            if (options.sort !== sort.classList.contains("is-enabled")) sort.click();
        }
        for (const [name, value] of [
            ["Index note filename", options.filename],
            ["Main", options.template],
        ]) {
            if (value === undefined) continue;
            const input = row(modal.contentEl, name).querySelector("input");
            input.value = value;
            input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        modal.close();
        settings.close();
        return previous;
    }, changes);
}

async function label(path: string, title: string) {
    await browser.waitUntil(
        () =>
            browser.execute(
                (p, text) =>
                    document.querySelector(`.nav-folder-title[data-path="${p}"] .nav-folder-title-content`)
                        ?.textContent === text,
                path,
                title
            ),
        { timeout: 10000, timeoutMsg: `Expected folder ${path} to display "${title}"` }
    );
}

async function order(first: string, second: string) {
    await browser.waitUntil(
        () =>
            browser.execute(
                (a, b) => {
                    const paths = Array.from(document.querySelectorAll(".nav-folder-title"), el =>
                        el.getAttribute("data-path")
                    );
                    return paths.includes(a) && paths.indexOf(b) > paths.indexOf(a);
                },
                first,
                second
            ),
        { timeout: 10000, timeoutMsg: `Expected ${first} before ${second}` }
    );
}

async function modify(content: string) {
    await browser.executeObsidian(
        ({ app }, path, text) => app.vault.modify(app.vault.getFileByPath(path), text),
        index,
        content
    );
}

describe("Explorer folder titles from index notes", function () {
    before(async function () {
        await browser.executeObsidian(async ({ app }) => {
            await (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin").getDefer().awaitFeatures();
            await app.vault.createFolder("projects/p042");
            await app.vault.createFolder("projects/p043");
        });
        await browser.executeObsidianCommand("file-explorer:open");
        await browser.executeObsidian(({ app }) => {
            const view = app.workspace.getLeavesOfType("file-explorer")[0].view as any;
            return view.fileItems.projects.setCollapsed(false);
        });
    });

    it("updates visible folder labels, handles rename and preserves the selected sort order", async function () {
        expect(await configure({ enabled: true, template: "title|#h1" })).toEqual({
            enabled: false,
            filename: "index.md",
        });
        await label(folder, "p042");

        await browser.executeObsidian(async ({ app }, path) => {
            await app.vault.create(path, "---\ntitle: Миграция биллинга\n---");
        }, index);
        await label(folder, "Миграция биллинга");
        await modify("---\ntitle: Zebra\n---");
        await label(folder, "Zebra");
        await order(sibling, folder);

        await browser.executeObsidian(async ({ app }, path) => {
            const view = app.workspace.getLeavesOfType("file-explorer")[0].view as any;
            view.setSortOrder("alphabeticalReverse");
            await view.startRenameFile(app.vault.getFolderByPath(path));
        }, folder);
        await label(folder, "p042");
        await browser.keys([..."draft-name"]);
        await modify("# Updated heading");
        await browser.waitUntil(() =>
            browser.executeObsidian(({ app }, path) => {
                const view = app.workspace.getLeavesOfType("file-explorer")[0].view as any;
                return view.fileItems[path].innerEl.textContent === "Updated heading";
            }, index)
        );
        await label(folder, "draft-name");
        await browser.keys(["Escape"]);
        await label(folder, "Updated heading");
        await order(folder, sibling);

        await modify("body without a title");
        await label(folder, "p042");
        await modify("# Restored heading");
        await label(folder, "Restored heading");

        const renamed = folder + "/overview.md";
        const moved = sibling + "/index.md";
        for (const [from, to, oldLabel, newLabel] of [
            [index, renamed, "p042", "p043"],
            [renamed, moved, "p042", "Restored heading"],
            [moved, index, "Restored heading", "p043"],
        ]) {
            await browser.executeObsidian(
                ({ app }, src, dest) => app.vault.rename(app.vault.getFileByPath(src), dest),
                from,
                to
            );
            await label(folder, oldLabel);
            await label(sibling, newLabel);
        }
        await browser.executeObsidian(({ app }, path) => app.vault.delete(app.vault.getFileByPath(path)), index);
        await label(folder, "p042");
        await browser.executeObsidian(async ({ app }, path) => {
            await app.vault.create(path, "# Recreated");
        }, index);
        await label(folder, "Recreated");

        await browser.executeObsidian(async ({ app }, path) => {
            await app.vault.create(path, "---\nproject: Billing\n---");
        }, renamed);
        await configure({ filename: "overview.md", template: "Project {{project}}" });
        await label(folder, "Project Billing");
        await configure({ enabled: false });
        await label(folder, "p042");
        await order(sibling, folder);
        expect(
            await browser.executeObsidian(
                ({ app }) => (app.workspace.getLeavesOfType("file-explorer")[0].view as any).sortOrder
            )
        ).toBe("alphabeticalReverse");
    });

    it("keeps native sorting with Sort off and delegates all four time orders with Sort on", async function () {
        await browser.executeObsidian(async ({ app }, path) => {
            await app.vault.create(path, "---\ntitle: Zebra\n---");
            (app.workspace.getLeavesOfType("file-explorer")[0].view as any).setSortOrder("alphabetical");
        }, folder + "/sort-key.md");
        await configure({ enabled: true, filename: "sort-key.md", template: "title", sort: true });
        await label(folder, "Zebra");
        await order(sibling, folder);
        await configure({ sort: false });
        await label(folder, "Zebra");
        await order(folder, sibling); // Obsidian's native folder order.
        const timeOrders = () =>
            browser.executeObsidian(({ app }) => {
                const view = app.workspace.getLeavesOfType("file-explorer")[0].view as any;
                return ["byCreatedTime", "byCreatedTimeReverse", "byModifiedTime", "byModifiedTimeReverse"].map(
                    mode => {
                        view.setSortOrder(mode);
                        return [app.vault.getRoot(), app.vault.getFolderByPath("projects")].map(parent =>
                            view.getSortedFolderItems(parent).map((item: { file: { path: string } }) => item.file.path)
                        );
                    }
                );
            });
        const native = await timeOrders();
        await browser.executeObsidian(({ app }) =>
            (app.workspace.getLeavesOfType("file-explorer")[0].view as any).setSortOrder("alphabetical")
        );
        await configure({ sort: true });
        await order(sibling, folder);
        expect(await timeOrders()).toEqual(native);
    });
});
