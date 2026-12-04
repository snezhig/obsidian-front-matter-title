import { SettingControl, SettingDefinition, SettingDefinitionItem } from "obsidian";
import { Feature } from "@src/Enum";
import { StrategyType, ValidatorType } from "@src/Feature/Alias/Types";
import { NoteLinkStrategy } from "@src/Feature/NoteLink/NoteLinkTypes";
import { KeyStorageInterface, PrimitiveItemInterface } from "@src/Storage/Interfaces";
import { SettingsType } from "./SettingsType";
import { settingLabel, t } from "@src/i18n/Locale";

function aliasChoice<T extends string>(
    label: "validator" | "strategy",
    item: PrimitiveItemInterface<T>,
    fallback: T,
    options: Record<T, string>,
    descriptions: Record<T, string>
): SettingDefinition {
    return {
        ...settingLabel(label),
        get desc() {
            return descriptions[item.value() || fallback];
        },
        render: setting => {
            setting.addDropdown(input =>
                input
                    .addOptions(options)
                    .setValue(item.value() || fallback)
                    .onChange((next: T) => {
                        item.set(next);
                        setting.setDesc(descriptions[next]);
                    })
            );
        },
    };
}

export function featureSettings(
    storage: KeyStorageInterface<SettingsType>,
    feature: Feature,
    bind: (control: SettingControl, item: PrimitiveItemInterface<unknown>) => SettingControl
): SettingDefinitionItem[] {
    const features = storage.get("features");
    const items: SettingDefinitionItem[] = [];
    const key = `features.${feature}.`;
    switch (feature) {
        case Feature.Explorer: {
            const config = features.get(feature);
            for (const field of ["sort", "folderTitles"] as const) {
                items.push({
                    ...settingLabel(`feature.explorer.${field}.name`),
                    desc: t(`feature.explorer.${field}.desc`),
                    control: bind({ type: "toggle", key: key + field }, config.get(field)),
                });
            }
            const filename = config.get("indexNoteName");
            items.push({
                ...settingLabel("feature.explorer.indexNoteName.name"),
                desc: t("feature.explorer.indexNoteName.desc"),
                render: setting => {
                    setting.addText(input =>
                        input.setValue(filename.value()).onChange(text => filename.set(text.trim()))
                    );
                },
            });
            break;
        }
        case Feature.Suggest:
            items.push({
                ...settingLabel("feature.suggest.insertAlias.name"),
                desc: t("feature.suggest.insertAlias.desc"),
                control: bind(
                    { type: "toggle", key: key + "insertAlias", defaultValue: true },
                    features.get(feature).get("insertAlias")
                ),
            });
            break;
        case Feature.Alias: {
            const config = features.get(feature);
            items.push(
                aliasChoice(
                    "validator",
                    config.get("validator"),
                    ValidatorType.FrontmatterRequired,
                    {
                        [ValidatorType.FrontmatterAuto]: t("feature.alias.validator.auto.name"),
                        [ValidatorType.FrontmatterRequired]: t("feature.alias.validator.required.name"),
                    },
                    {
                        [ValidatorType.FrontmatterAuto]: t("feature.alias.validator.auto.desc"),
                        [ValidatorType.FrontmatterRequired]: t("feature.alias.validator.required.desc"),
                    }
                ),
                aliasChoice(
                    "strategy",
                    config.get("strategy"),
                    StrategyType.Ensure,
                    {
                        [StrategyType.Ensure]: t("feature.alias.strategy.ensure.name"),
                        [StrategyType.Adjust]: t("feature.alias.strategy.adjust.name"),
                        [StrategyType.Replace]: t("feature.alias.strategy.replace.name"),
                    },
                    {
                        [StrategyType.Ensure]: t("feature.alias.strategy.ensure.desc"),
                        [StrategyType.Adjust]: t("feature.alias.strategy.adjust.desc"),
                        [StrategyType.Replace]: t("feature.alias.strategy.replace.desc"),
                    }
                )
            );
            break;
        }
        case Feature.NoteLink: {
            const config = features.get(feature);
            const approval = config.get("approval");
            items.push(
                {
                    ...settingLabel("feature.noteLink.strategy.name"),
                    desc: t("feature.noteLink.strategy.desc"),
                    control: bind(
                        {
                            type: "dropdown",
                            key: key + "strategy",
                            defaultValue: NoteLinkStrategy.OnlyEmpty,
                            options: {
                                [NoteLinkStrategy.All]: t("feature.noteLink.strategy.options.all"),
                                [NoteLinkStrategy.OnlyEmpty]: t("feature.noteLink.strategy.options.onlyEmpty"),
                            },
                        },
                        config.get("strategy")
                    ),
                },
                {
                    ...settingLabel("feature.noteLink.approval.name"),
                    desc: t("feature.noteLink.approval.desc"),
                    render: setting => {
                        setting.addDropdown(input =>
                            input
                                .addOptions({
                                    Y: t("feature.noteLink.approval.options.showModal"),
                                    N: t("feature.noteLink.approval.options.auto"),
                                })
                                .setValue(approval.value() ? "Y" : "N")
                                .onChange(value => approval.set(value === "Y"))
                        );
                    },
                }
            );
            break;
        }
    }

    items.push({
        type: "group",
        heading: t("template.features.name"),
        items: (["main", "fallback"] as const).map(type => {
            const item = features.get(feature).get("templates").get(type);
            const common = storage.get("templates").get("common").get(type);
            const description = () =>
                item.value() ? t("template.specific") : t("template.used", { value: common.value() });
            return {
                ...settingLabel(`template.${type}`),
                get desc() {
                    return description();
                },
                render: setting => {
                    setting.addText(input =>
                        input
                            .setValue(item.value() ?? "")
                            .setPlaceholder(common.value() ?? "")
                            .onChange(value => {
                                item.set(value);
                                setting.setDesc(description());
                            })
                    );
                },
            };
        }),
    });
    return items;
}
