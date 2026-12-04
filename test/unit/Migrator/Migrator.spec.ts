import { mock } from "jest-mock-extended";
import { Migrator } from "@src/Migrator/Migrator";
import PluginHelper from "@src/Utils/PluginHelper";

test("moves a pre-3.8 feature template and keeps the common template", () => {
    const common = { main: "title", fallback: "" };
    const explorer = { main: "folder", fallback: "" };
    (globalThis as any).PLUGIN_VERSION = "4.4.2";
    const settings = { ...PluginHelper.createDefaultSettings(), version: "3.7.0", templates: { common, explorer } };
    const migrated = new Migrator(settings, mock()).migrate("4.4.2");

    expect(migrated.templates).toEqual({ common });
    expect(migrated.features.explorer.templates).toEqual(explorer);
});
