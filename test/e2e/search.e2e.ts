import { $, browser, expect } from "@wdio/globals";

const resultTitle = ".workspace-leaf-content[data-type='search'] .search-result-file-title .tree-item-inner";

async function setQuery(query: string, popout = false) {
    await browser.executeObsidian(
        ({ app }, query, popout) => {
            const leaf = app.workspace
                .getLeavesOfType("search")
                .find(leaf => (leaf.view.containerEl.ownerDocument !== document) === popout);
            (leaf.view as any).setQuery(query);
        },
        query,
        popout
    );
}

async function expectTitle(title: string) {
    const label = $(resultTitle);
    await label.waitForDisplayed();
    await expect(label).toHaveText(title);
}

describe("Front Matter Title — Search", function () {
    before(async function () {
        await browser.executeObsidian(async ({ app }) => {
            await (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin").getDefer().awaitFeatures();
        });
    });

    it("keeps the result title through two close/reopen cycles and opens the file on click", async function () {
        await browser.executeObsidian(({ app }) => app.workspace.openLinkText("linker", "", true));
        await browser.executeObsidianCommand("global-search:open");
        await setQuery("file:202208251731");
        await expectTitle("Hello From Frontmatter");

        for (let cycle = 0; cycle < 2; cycle++) {
            await browser.executeObsidian(({ app }) => app.workspace.detachLeavesOfType("search"));
            await browser.executeObsidianCommand("global-search:open");
            await setQuery("file:202208251731");
            await expectTitle("Hello From Frontmatter");
        }

        await browser.keys("Escape"); // Dismiss search suggestions before clicking the result.
        await $(resultTitle).click();
        await browser.waitUntil(() =>
            browser.executeObsidian(({ app }) => app.workspace.getActiveFile()?.path === "202208251731.md")
        );
    });

    it("keeps searches in both windows working after detached results are cleaned up", async function () {
        await browser.executeObsidianCommand("global-search:open");
        await setQuery("file:202208251731");
        await expectTitle("Hello From Frontmatter");
        const main = await browser.getWindowHandle();
        await browser.executeObsidian(async ({ app }) => {
            // moveLeafToPopout leaves an existing Search in place on Obsidian 1.15.1.
            await app.workspace.openPopoutLeaf().setViewState({ type: "search", active: true });
        });
        const popout = await browser.waitUntil(async () => (await browser.getWindowHandles()).find(id => id !== main));
        try {
            await setQuery("file:202208251731", true);
            await browser.switchToWindow(popout);
            await expectTitle("Hello From Frontmatter");
            await browser.switchToWindow(main);
            await setQuery("file:mentioner");
            await expectTitle("The Mentioner Note");

            await browser.pause(11000); // Cross the shared wrapper's 10-second cleanup timer.
            await setQuery("file:linker", true);
            await browser.switchToWindow(popout);
            await expectTitle("The Linker Note");
        } finally {
            await browser.switchToWindow(popout);
            await browser.closeWindow();
            await browser.switchToWindow(main);
        }
        await setQuery("file:202208251731");
        await expectTitle("Hello From Frontmatter");

        await browser.executeObsidianCommand("obsidian-front-matter-title-plugin:ofmt-features-stop");
        await expectTitle("202208251731");
    });
});
