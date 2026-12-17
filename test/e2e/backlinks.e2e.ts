import { $, browser } from "@wdio/globals";
import { waitForFeatures } from "./waitForFeatures";

async function openUnlinkedMentions(pane: "backlink" | "outgoing-link", note: string) {
    await browser.executeObsidian(
        async ({ app }, pane, note) => {
            app.workspace.detachLeavesOfType(pane);
            await app.workspace.openLinkText(note, "", true);
            (app as any).commands.executeCommandById(pane === "backlink" ? "backlink:open" : "outgoing-links:open");
        },
        pane,
        note
    );

    const header = await $(`.${pane}-pane`).$(".tree-item-self*=Unlinked mentions");
    await header.waitForDisplayed();
    if ((await header.getAttribute("class")).includes("is-collapsed")) {
        await header.click();
    }
    return header.nextElement();
}

describe("Front Matter Title — Backlinks and Outgoing links", function () {
    it("shows the linking note's frontmatter title in the backlinks pane", async function () {
        await waitForFeatures();
        await browser.executeObsidian(({ app }) => app.workspace.openLinkText("202208251731", "", true));
        await browser.executeObsidian(({ app }) => (app as any).commands.executeCommandById("backlink:open"));

        await browser.waitUntil(
            async () => {
                const titles: string[] = await browser.execute(() => {
                    const pane = document.querySelector(".backlink-pane");
                    if (!pane) return [];
                    return Array.from(pane.querySelectorAll(".tree-item-inner")).map(e => e.textContent ?? "");
                });
                return titles.some(t => t.includes("The Linker Note"));
            },
            { timeout: 20000, timeoutMsg: "backlink pane did not show the source note's title (#240)" }
        );
    });

    it("shows the source title in a reopened Backlinks pane (#190, #246, #284)", async function () {
        const results = await openUnlinkedMentions("backlink", "202208251731");
        await results.$(".tree-item-inner=The Mentioner Note").waitForDisplayed();
    });

    it("shows each destination title and links to the selected file in Outgoing links (#284)", async function () {
        const destination = "folder/202208251731.md";
        const source = "mentioner.md";
        await browser.executeObsidian(async ({ app }, path) => {
            await app.vault.create(path, "---\ntitle: Another Destination\n---");
        }, destination);

        const results = await openUnlinkedMentions("outgoing-link", source);
        const label = ".search-result-file-match-destination-file-name";
        await results.$(`${label}=Hello From Frontmatter`).waitForDisplayed();
        const other = await results.$(`${label}=Another Destination`);
        await other.waitForDisplayed();
        await other.click();
        await browser.waitUntil(
            () =>
                browser.executeObsidian(
                    ({ app }, source, dest) => !!app.metadataCache.resolvedLinks[source]?.[dest],
                    source,
                    destination
                ),
            { timeout: 10000, timeoutMsg: "The outgoing mention did not link to the selected destination" }
        );

        const linked = await $(".outgoing-link-pane .outgoing-link-item").$(
            ".tree-item-inner-text=Another Destination"
        );
        await linked.waitForDisplayed();
        await linked.click();
        await browser.waitUntil(
            () => browser.executeObsidian(({ app }, path) => app.workspace.getActiveFile()?.path === path, destination),
            { timeoutMsg: "The outgoing link did not open the selected destination" }
        );
    });
});
