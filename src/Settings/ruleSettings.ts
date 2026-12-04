import { SettingDefinition, TextComponent } from "obsidian";
import { ObjectItemInterface } from "@src/Storage/Interfaces";
import { SettingsType } from "./SettingsType";
import { settingLabel, t } from "@src/i18n/Locale";

export function ruleSettings(rules: ObjectItemInterface<SettingsType["rules"]>): SettingDefinition[] {
    const paths = rules.get("paths");
    const mode = paths.get("mode");
    const values = paths.get("values");
    const delimiter = rules.get("delimiter");
    const enabled = delimiter.get("enabled");
    const value = delimiter.get("value");

    return [
        {
            ...settingLabel("rule.path.name"),
            get desc() {
                return t(`rule.path.${mode.value()}.desc`);
            },
            render: setting => {
                setting
                    .addDropdown(input =>
                        input
                            .addOptions({ white: t("rule.path.white.name"), black: t("rule.path.black.name") })
                            .setValue(mode.value())
                            .onChange((next: "white" | "black") => {
                                mode.set(next);
                                setting.setDesc(t(`rule.path.${next}.desc`));
                            })
                    )
                    .addTextArea(input =>
                        input
                            .setValue(values.value().join("\n"))
                            .onChange(text => values.set(text.split("\n").filter(Boolean)))
                    );
            },
        },
        {
            ...settingLabel("rule.delimiter.name"),
            desc: t("rule.delimiter.desc"),
            render: setting => {
                const placeholder = () =>
                    t(enabled.value() ? "rule.delimiter.placeholder.join" : "rule.delimiter.placeholder.first");
                setting.addDropdown(input =>
                    input
                        .addOptions({ N: t("rule.delimiter.first"), Y: t("rule.delimiter.join") })
                        .setValue(enabled.value() ? "Y" : "N")
                        .onChange(next => {
                            enabled.set(next === "Y");
                            value.set("");
                            delimiterInput.setValue("").setDisabled(!enabled.value()).setPlaceholder(placeholder());
                        })
                );
                const delimiterInput = new TextComponent(setting.controlEl)
                    .setValue(value.value())
                    .setPlaceholder(placeholder())
                    .setDisabled(!enabled.value())
                    .onChange(text => value.set(text));
            },
        },
    ];
}
