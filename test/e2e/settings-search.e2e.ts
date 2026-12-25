import { browser, expect } from "@wdio/globals";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const pluginId = "obsidian-front-matter-title-plugin";
const settingsDir = join(".obsidian", "plugins", pluginId);

const featureNames = [
    "Alias",
    "Explorer",
    "Graph",
    "Header",
    "Bookmarks",
    "Search",
    "Suggest",
    "Tabs",
    "Inline",
    "Canvas",
    "Backlink",
    "Note Link",
    "Window Frame Title",
];

async function observeChanges() {
    await browser.executeObsidian(async ({ app }, id) => {
        const plugin = (app as any).plugins.getPlugin(id);
        await plugin.getDefer().awaitFeatures();
        const calls = { saves: 0, reloads: 0 };
        (window as any).settingsCalls = calls;
        const reload = plugin.reloadFeatures.bind(plugin);
        const save = plugin.saveData.bind(plugin);
        plugin.reloadFeatures = () => {
            calls.reloads++;
            return reload();
        };
        plugin.saveData = (data: unknown) => {
            calls.saves++;
            return save(data);
        };
    }, pluginId);
}

async function counts() {
    return browser.execute(() => (window as any).settingsCalls);
}

async function openSettings(popout: boolean) {
    await browser.executeObsidian(({ app }, separate) => {
        (app.vault as any).setConfig("settingsPopoutWindow", separate);
        (app as any).setting.open();
    }, popout);
    await browser.waitUntil(() =>
        browser.executeObsidian(({ app }, separate) => {
            const input = (app as any).setting.searchComponent.inputEl;
            return input.isConnected && (input.ownerDocument !== document) === separate;
        }, popout)
    );
}

async function waitForPageTransition() {
    await browser.waitUntil(() =>
        browser.executeObsidian(({ app }) => {
            const settings = (app as any).setting;
            const page: HTMLElement = settings.getCurrentPageEl();
            // Since 1.16 the tab content shares a screen with a separate title.
            const screen: HTMLElement = settings.getCurrentScreenEl?.() ?? page;
            return page.isShown() && screen.parentElement.childElementCount === 1;
        })
    );
}

async function closeSettings() {
    await browser.executeObsidian(({ app }) => (app as any).setting.close());
}

async function search(query: string, name: string, keyboard = false) {
    await browser.executeObsidian(({ app }, text) => {
        const input = (app as any).setting.searchComponent.inputEl as HTMLInputElement;
        input.focus();
        input.value = text;
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }, query);
    await browser.waitUntil(
        () =>
            browser.executeObsidian(
                async ({ app }, target, keyboard) => {
                    const results: HTMLElement = (app as any).setting.searchResultsEl;
                    const result = Array.from(
                        results.querySelectorAll<HTMLElement>(".setting-search-result-item")
                    ).find(el => el.textContent === target && el.isShown());
                    if (!result) return false;
                    if (keyboard) {
                        // The initial search can redraw the list and detach the focused row.
                        result.focus();
                        await new Promise(resolve => requestAnimationFrame(resolve));
                        return result.ownerDocument.activeElement === result;
                    }
                    result.click();
                    return true;
                },
                name,
                keyboard
            ),
        { timeoutMsg: `Missing search result "${name}" for "${query}"` }
    );
    if (keyboard) await browser.keys(["Enter"]);
    await browser.waitUntil(
        () =>
            browser.executeObsidian(({ app }, target) => {
                const settings = (app as any).setting;
                const row = settings.searchComponent.inputEl.ownerDocument.activeElement?.closest(".setting-item");
                return (
                    settings.activeTab?.id === "obsidian-front-matter-title-plugin" &&
                    row?.querySelector(".setting-item-name")?.textContent === target
                );
            }, name),
        { timeoutMsg: `Search did not focus the setting "${name}"` }
    );
}

async function edit(name: string, value: string | boolean) {
    return browser.executeObsidian(
        ({ app }, target, value) => {
            const page: HTMLElement = (app as any).setting.getCurrentPageEl();
            const row = Array.from(page.querySelectorAll<HTMLElement>(".setting-item")).find(
                el => el.querySelector(".setting-item-name")?.textContent === target
            );
            if (typeof value === "boolean") {
                const toggle = row.querySelector<HTMLElement>(".checkbox-container");
                if (toggle.classList.contains("is-enabled") !== value) toggle.click();
                return toggle.classList.contains("is-enabled");
            }
            const input = row.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
                "input, select, textarea"
            );
            input.value = value;
            input.dispatchEvent(new Event(input.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
            return input.value;
        },
        name,
        value
    );
}

describe("Front Matter Title — native settings search", function () {
    it("indexes a fresh installation and applies one edit session opened with the keyboard", async function () {
        const vault = mkdtempSync(join(tmpdir(), "ofmt-fresh-"));
        await browser.reloadObsidian({ vault, copy: false });
        await observeChanges();
        await openSettings(false);
        await search("caught errors in console", "Debug info", true);
        const layout = await browser.executeObsidian(({ app }, id) => {
            const root: HTMLElement = (app as any).setting.getCurrentPageEl();
            return {
                defaults: (app as any).plugins.getPlugin(id).storage.collect(),
                sections: Array.from(
                    root.querySelectorAll(".setting-item-heading .setting-item-name"),
                    el => el.textContent
                ),
                links: Array.from(root.querySelectorAll("a"), link => link.href),
                toggles: Array.from(
                    root.querySelectorAll(".checkbox-container"),
                    el => el.closest(".setting-item").querySelector(".setting-item-name").textContent
                ),
                visibleManage: Array.from(root.querySelectorAll<HTMLElement>(".mod-navigable")).filter(el =>
                    el.isShown()
                ).length,
            };
        }, pluginId);
        expect(layout.sections).toEqual(["Settings for plugin", "Rules", "Features", "Util"]);
        expect(layout.toggles).toEqual([...featureNames, "Debug info", "Boot in background"]);
        expect(layout.visibleManage).toBe(0);
        for (const suffix of ["Templates.md", "Processor.md", "Features/NoteLink.md", "buymeacoffee.com/snezhig"]) {
            expect(layout.links.some(link => link.endsWith(suffix))).toBe(true);
        }
        await closeSettings();
        expect(await counts()).toEqual({ saves: 0, reloads: 0 });
        expect(existsSync(join(vault, settingsDir, "data.json"))).toBe(false);
        await openSettings(false);
        await search("Boot delay", "Boot delay", true);
        expect(await edit("Boot delay", "abc")).toBe("0");
        expect(await edit("Boot delay", "45ms")).toBe("45");
        expect(await edit("Boot in background", false)).toBe(false);
        expect(await edit("Debug info", true)).toBe(true);
        await edit("Processor", "replace");
        await edit("Pattern", "remove me");
        expect(await counts()).toEqual({ saves: 0, reloads: 0 });
        await closeSettings();
        await browser.waitUntil(async () => (await counts()).reloads === 1);
        expect(await counts()).toEqual({ saves: 1, reloads: 1 });
        const saved = JSON.parse(readFileSync(join(vault, settingsDir, "data.json"), "utf8"));
        expect(saved).toEqual({
            ...layout.defaults,
            boot: { background: false, delay: 45 },
            debug: true,
            processor: { type: "replace", args: ["remove me", "", ""] },
        });
    });

    it("opens Manage for every enabled feature and shows its own controls", async function () {
        await browser.reloadObsidian({ vault: "test/vaults/simple" });
        await openSettings(false);
        await search("Replace shown titles in the file explorer", "Explorer");
        const specific: Record<string, string[]> = {
            Alias: ["Validator", "Strategy"],
            Explorer: ["Sort", "Folder titles from index notes", "Index note filename"],
            Suggest: ["Add title to inserted links"],
            "Note Link": ["Strategy", "Approval"],
        };
        for (const name of featureNames) {
            await edit(name, true);
            await browser.executeObsidian(({ app }, feature) => {
                const tab: HTMLElement = (app as any).setting.activeTab.containerEl;
                const manage = Array.from(tab.querySelectorAll<HTMLElement>(".mod-navigable")).find(
                    el => el.textContent.trim() === `Manage · ${feature}` && el.isShown()
                );
                if (!manage) throw new Error(`Missing Manage for ${feature}`);
                manage.click();
            }, name);
            // 1.13 animates both pages before detaching the previous one.
            await waitForPageTransition();
            const fields = await browser.executeObsidian(({ app }) => {
                const settings = (app as any).setting;
                const page: HTMLElement = settings.getCurrentPageEl();
                const fields = Array.from(
                    page.querySelectorAll(".setting-items .setting-item-name"),
                    el => el.textContent
                );
                settings.closePage();
                return fields;
            });
            await waitForPageTransition();
            expect(fields).toEqual([...(specific[name] ?? []), "Main", "Fallback"]);
        }
        await closeSettings();
    });

    it("preserves a 4.4.2 profile across search, Manage, popout close and restart in Russian", async function () {
        const vault = mkdtempSync(join(tmpdir(), "ofmt-upgrade-"));
        const dir = join(vault, settingsDir);
        mkdirSync(dir, { recursive: true });
        const dataFile = join(dir, "data.json");
        const profile = JSON.parse(readFileSync(join("test/vaults/simple", settingsDir, "data.json"), "utf8"));
        profile.version = "4.4.2";
        profile.boot = { delay: 25, background: true };
        profile.templates.common = { main: "custom_title", fallback: "#heading" };
        profile.features.explorer = {
            enabled: true,
            sort: false,
            folderTitles: true,
            indexNoteName: "home.md",
            templates: { main: null, fallback: "folder" },
        };
        profile.features.suggest.insertAlias = false;
        profile.features.alias.strategy = "adjust";
        profile.processor = { type: "replace", args: ["foo", "g", "bar"] };
        profile.rules = {
            paths: { mode: "white", values: ["notes/", "daily/"] },
            delimiter: { enabled: true, value: " / " },
        };
        writeFileSync(dataFile, JSON.stringify(profile));
        await browser.reloadObsidian({ vault, copy: false });
        await observeChanges();
        await openSettings(true);
        await search("Index note filename", "Index note filename");
        await closeSettings();
        expect(await counts()).toEqual({ saves: 0, reloads: 0 });
        const version = await browser.executeObsidian(
            ({ app }, id) => (app as any).plugins.getPlugin(id).manifest.version,
            pluginId
        );
        const expected = { ...profile, version };
        const read = () => JSON.parse(readFileSync(dataFile, "utf8"));
        expect({ ...read(), version }).toEqual(expected);
        await openSettings(true);
        await search("Index note filename", "Index note filename");
        expect(await edit("Index note filename", " folder.md ")).toBe(" folder.md ");
        await edit("Fallback", "");
        await search("Add title to inserted links", "Add title to inserted links");
        expect(await edit("Add title to inserted links", true)).toBe(true);
        await search("Modifies resolved title", "Processor");
        await edit("Processor", "functionV2");
        await edit("Function V2", "return obj.title");
        await edit("Processor", "replace");
        expect(
            await browser.executeObsidian(({ app }) => {
                const root: HTMLElement = (app as any).setting.getCurrentPageEl();
                return Array.from(root.querySelectorAll(".setting-item"))
                    .filter(el =>
                        ["Pattern", "Flags", "Replacement"].includes(
                            el.querySelector(".setting-item-name")?.textContent
                        )
                    )
                    .map(el => el.querySelector("input").value);
            })
        ).toEqual(profile.processor.args);
        await edit("Pattern", "bar");
        await edit("Replacement", "foo");
        await edit("List values", "N");
        expect(
            await browser.executeObsidian(({ app }) => {
                const root: HTMLElement = (app as any).setting.getCurrentPageEl();
                const row = Array.from(root.querySelectorAll(".setting-item")).find(
                    el => el.querySelector(".setting-item-name")?.textContent === "List values"
                );
                return row.querySelector("input").disabled;
            })
        ).toBe(true);
        expect(await counts()).toEqual({ saves: 0, reloads: 0 });
        await closeSettings();
        await browser.waitUntil(async () => (await counts()).reloads === 1);
        expect(await counts()).toEqual({ saves: 1, reloads: 1 });
        expected.features.suggest.insertAlias = true;
        expected.features.explorer.indexNoteName = "folder.md";
        expected.features.explorer.templates.fallback = "";
        expected.processor.args = ["bar", "g", "foo"];
        expected.rules.delimiter = { enabled: false, value: "" };
        expect(read()).toEqual(expected);
        await browser.execute(() => localStorage.setItem("language", "ru"));
        await browser.reloadObsidian();
        await observeChanges();
        expect(
            await browser.executeObsidian(
                ({ app }, id) => (app as any).plugins.getPlugin(id).storage.collect(),
                pluginId
            )
        ).toEqual(expected);
        await openSettings(true);
        await search("перехваченных ошибках", "Отладочная информация");
        await search("Boot delay", "Задержка запуска");
        await search("Explorer", "Файловый менеджер");
        await search("Проводник", "Файловый менеджер");
        await search("Note Link", "Note Link");
        await search("Ссылки в заметке", "Note Link");
        for (const query of ["Function V2", "Функция V2", "Функция", "Замена"]) {
            await search(query, "Обработчик заголовка");
        }
        const modes = await browser.executeObsidian(({ app }) => {
            const doc: Document = (app as any).setting.searchComponent.inputEl.ownerDocument;
            const row = doc.activeElement.closest(".setting-item");
            const select = row.querySelector<HTMLSelectElement>('select:not([aria-hidden="true"])');
            return Array.from(select.options, option => option.text);
        });
        expect(modes).toEqual(["Отключён", "Replace", "Function", "Function V2"]);
        await search("Index note filename", "Имя индексной заметки");
        await search("Имя индексной заметки", "Имя индексной заметки");
        await closeSettings();
        expect(await counts()).toEqual({ saves: 0, reloads: 0 });
        expect(read()).toEqual(expected);
    });

    it("opens the processor selector by its Chinese and English mode names", async function () {
        await browser.execute(() => localStorage.setItem("language", "zh"));
        await browser.reloadObsidian();
        await openSettings(true);
        for (const query of ["函数", "Function", "替换", "Replace"]) {
            await search(query, "处理器");
        }
        await closeSettings();
    });
});
