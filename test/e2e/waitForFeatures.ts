import { browser } from "@wdio/globals";

export async function waitForFeatures() {
    await browser.executeObsidian(async ({ app }) => {
        const plugin = (app as any).plugins.getPlugin("obsidian-front-matter-title-plugin");
        await plugin.getDefer().awaitFeatures();
    });
}
