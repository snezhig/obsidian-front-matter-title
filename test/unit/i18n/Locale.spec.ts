import en from "@src/i18n/en";
import zh from "@src/i18n/zh";
import zhTw from "@src/i18n/zh-tw";

async function loadLocale(language: string) {
    jest.resetModules();
    jest.doMock("obsidian", () => ({ getLanguage: () => language, moment: { locale: () => "en" } }));
    return import("@src/i18n/Locale");
}

describe("plugin interface language", () => {
    it.each([
        ["zh-TW", zhTw.settings],
        ["zh-tw", zhTw.settings],
        ["zh-HK", zh.settings],
        ["xx", en.settings],
        ["en", en.settings],
    ])("uses the settings translation for %s", async (language, expected) => {
        const { t } = await loadLocale(language);
        expect(t("settings")).toBe(expected);
    });

    it("looks up the Brazilian Portuguese resource and falls back for missing translations", async () => {
        const { t } = await loadLocale("pt-br");
        const { default: i18next } = await import("i18next");
        expect(i18next.languages).toEqual(["pt-BR", "pt", "en"]);
        expect(t("settings")).toBe(en.settings);
    });
});
