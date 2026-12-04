import { browser, expect } from "@wdio/globals";
import type { TFileExplorerView } from "obsidian";

describe("File Explorer with other plugins", function () {
    it("calls prototype hooks installed after Front Matter Title on the open row and view", async function () {
        await browser.executeObsidian(async ({ app }) => {
            await (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin").getDefer().awaitFeatures();
        });
        await browser.executeObsidianCommand("file-explorer:open");
        const result = await browser.executeObsidian(({ app }) => {
            const view = app.workspace.getLeavesOfType("file-explorer")[0].view as TFileExplorerView;
            const row = view.fileItems["202208251731.md"];
            const root = app.vault.getRoot();
            (view as any).setSortOrder("byModifiedTime");

            function hook(target: object, key: string, onCall: (receiver: object, args: unknown[]) => void) {
                let proto = Object.getPrototypeOf(target);
                while (!Object.hasOwn(proto, key)) proto = Object.getPrototypeOf(proto);
                const original = Object.getOwnPropertyDescriptor(proto, key);
                proto[key] = function (...args: unknown[]) {
                    onCall(this, args);
                    return original.value.apply(this, args);
                };
                return () => Object.defineProperty(proto, key, original);
            }

            let rowCalls = 0;
            let sortCalls = 0;
            const restoreRow = hook(row, "updateTitle", (receiver, args) => {
                if (receiver === row && args.length === 0) rowCalls++;
            });
            try {
                const restoreSort = hook(view, "getSortedFolderItems", (receiver, args) => {
                    if (receiver === view && args.length === 1 && args[0] === root) sortCalls++;
                });
                try {
                    row.updateTitle();
                    const rows = view.getSortedFolderItems(root);
                    return { rowCalls, sortCalls, label: row.innerEl.textContent, containsRow: rows.includes(row) };
                } finally {
                    restoreSort();
                }
            } finally {
                restoreRow();
            }
        });
        expect(result).toEqual({ rowCalls: 1, sortCalls: 1, label: "Hello From Frontmatter", containsRow: true });
    });
});
