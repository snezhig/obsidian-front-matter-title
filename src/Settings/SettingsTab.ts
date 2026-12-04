import { Plugin, PluginSettingTab, SettingDefinitionItem, SettingControl } from "obsidian";
import { SettingsEvent, SettingsType } from "./SettingsType";
import Event from "@src/Components/EventDispatcher/Event";
import ObjectHelper from "@src/Utils/ObjectHelper";
import EventDispatcherInterface from "@src/Components/EventDispatcher/Interfaces/EventDispatcherInterface";
import { KeyStorageInterface, PrimitiveItemInterface } from "@src/Storage/Interfaces";
import FeatureHelper from "@src/Utils/FeatureHelper";
import { documentation } from "./documentation";
import { settingLabel, t } from "@src/i18n/Locale";
import { renderDonation } from "./donation";
import { featureSettings } from "./featureSettings";
import { processorSettings } from "./processorSettings";
import { ruleSettings } from "./ruleSettings";
import { ProcessorTypes } from "@src/Components/Processor/ProcessorUtils";

export default class SettingsTab extends PluginSettingTab {
    private pendingHide = false;
    private previous: SettingsType;
    private controls = new Map<string, PrimitiveItemInterface<unknown>>();
    private processorArgs = new Map<ProcessorTypes, string[]>();

    constructor(
        plugin: Plugin,
        private storage: KeyStorageInterface<SettingsType>,
        private dispatcher: EventDispatcherInterface<SettingsEvent>,
        private features: FeatureHelper
    ) {
        super(plugin.app, plugin);
        this.previous = this.storage.collect();
    }

    private bind(control: SettingControl, item: PrimitiveItemInterface<unknown>): SettingControl {
        this.controls.set(control.key, item);
        return control;
    }

    getControlValue(key: string): unknown {
        // Search navigation can hide and immediately render the same tab when
        // leaving a sub-page. A new render keeps the current edit session open.
        this.pendingHide = false;
        return this.controls.get(key)?.value();
    }

    setControlValue(key: string, value: unknown): void {
        this.controls.get(key)?.set(value);
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        this.controls.clear();
        const common = this.storage.get("templates").get("common");
        const boot = this.storage.get("boot");
        const delay = boot.get("delay");
        return [
            {
                type: "group",
                heading: t("settings"),
                items: (["main", "fallback"] as const).map(type => ({
                    ...settingLabel(`template.common.${type}.name`),
                    desc: documentation(t(`template.common.${type}.desc`), "Templates.md"),
                    control: this.bind(
                        { type: "text", key: `templates.common.${type}`, placeholder: t("template.placeholder") },
                        common.get(type)
                    ),
                })),
            },
            ...processorSettings(this.storage.get("processor"), this.processorArgs, () => this.update()),
            { type: "group", heading: t("rule.name"), items: ruleSettings(this.storage.get("rules")) },
            {
                type: "group",
                heading: t("features"),
                items: this.features.getOrderedFeatures().flatMap(feature => {
                    const enabled = this.storage.get("features").get(feature).get("enabled");
                    const label = settingLabel(`feature.${feature}.name`);
                    const desc = this.features.getDescription(feature);
                    const doc = this.features.getDocSection(feature);
                    return [
                        {
                            ...label,
                            desc: doc ? documentation(desc, doc) : desc,
                            control: this.bind({ type: "toggle", key: `features.${feature}.enabled` }, enabled),
                        },
                        {
                            type: "page" as const,
                            name: `${t("manage")} · ${label.name}`,
                            visible: () => enabled.value(),
                            items: featureSettings(this.storage, feature, (control, item) => this.bind(control, item)),
                        },
                    ];
                }),
            },
            {
                type: "group",
                heading: t("util"),
                items: [
                    {
                        ...settingLabel("debug_info.title"),
                        desc: t("debug_info.desc"),
                        control: this.bind({ type: "toggle", key: "debug" }, this.storage.get("debug")),
                    },
                    {
                        ...settingLabel("boot_delay.title"),
                        desc: t("boot_delay.desc"),
                        render: setting => {
                            setting.addText(input =>
                                input.setValue(String(delay.value())).onChange(text => {
                                    const value = parseInt(text) || 0;
                                    input.setValue(String(value));
                                    delay.set(value);
                                })
                            );
                        },
                    },
                    {
                        ...settingLabel("boot_background.title"),
                        desc: t("boot_background.desc"),
                        control: this.bind({ type: "toggle", key: "boot.background" }, boot.get("background")),
                    },
                ],
            },
            { name: t("coffee"), render: renderDonation },
        ];
    }

    hide(): void {
        this.pendingHide = true;
        queueMicrotask(() => {
            if (this.pendingHide) this.applyChanges();
        });
    }

    private applyChanges(): void {
        this.pendingHide = false;
        this.processorArgs.clear();
        const actual = this.storage.collect();
        const changed = ObjectHelper.compare(this.previous, actual);
        if (Object.keys(changed).length) {
            this.dispatcher.dispatch("settings:changed", new Event({ old: this.previous, actual, changed }));
            this.previous = actual;
        }
    }
}
