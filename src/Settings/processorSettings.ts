import { SettingDefinition } from "obsidian";
import { ProcessorTypes } from "@src/Components/Processor/ProcessorUtils";
import { ObjectItemInterface } from "@src/Storage/Interfaces";
import { SettingsType } from "./SettingsType";
import { settingLabel, t } from "@src/i18n/Locale";
import { documentation } from "./documentation";

export function processorSettings(
    processor: ObjectItemInterface<SettingsType["processor"]>,
    drafts: Map<ProcessorTypes, string[]>,
    update: () => void
): SettingDefinition[] {
    const type = processor.get("type");
    const args = processor.get("args");
    const current = type.value();
    const options = {
        "": t("disabled"),
        [ProcessorTypes.Replace]: t("processor.replace.name"),
        [ProcessorTypes.Function]: t("processor.function.name"),
        [ProcessorTypes.FunctionV2]: t("processor.functionV2.name"),
    };
    const description = documentation(t("processor.desc"), "Processor.md");
    if (current === ProcessorTypes.Replace) {
        description.createEl("br");
        description.appendText(t("processor.replace.desc") + " ");
        description.createEl("code", { text: "title.replace(new RegExp(pattern, flags), replacement)" });
    }
    const defs: SettingDefinition[] = [
        {
            ...settingLabel(
                "processor.name",
                "processor.replace.name",
                "processor.function.name",
                "processor.functionV2.name"
            ),
            desc: description,
            render: setting => {
                setting.addDropdown(input =>
                    input
                        .addOptions(options)
                        .setValue(current ?? "")
                        .onChange((next: ProcessorTypes | "") => {
                            const value = next || null;
                            drafts.set(current, args.value());
                            type.set(value);
                            args.set(drafts.get(value) ?? (value === ProcessorTypes.Replace ? ["", "", ""] : []));
                            update();
                        })
                );
            },
        },
    ];
    if (current === ProcessorTypes.Replace) {
        for (const [i, field] of (["pattern", "flags", "replacement"] as const).entries()) {
            defs.push({
                ...settingLabel(`processor.replace.${field}.name`),
                desc: t(`processor.replace.${field}.desc`),
                render: setting => {
                    setting.addText(input =>
                        input.setValue(args.value()[i] ?? "").onChange(text => {
                            const next = args.value().slice();
                            while (next.length < 3) next.push("");
                            next[i] = text;
                            args.set(next);
                        })
                    );
                },
            });
        }
    } else if (current === ProcessorTypes.Function || current === ProcessorTypes.FunctionV2) {
        const param = current === ProcessorTypes.Function ? "title" : "obj";
        defs.push({
            ...settingLabel(`processor.${current}.name`),
            desc: `${t(`processor.${current}.desc`)} new Function('${param}', #${t(
                `processor.${current}.valueDesc`
            )}#)`,
            render: setting => {
                setting.addTextArea(input => input.setValue(args.value().join()).onChange(text => args.set([text])));
            },
        });
    }
    return defs;
}
