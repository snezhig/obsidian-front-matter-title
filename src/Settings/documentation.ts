import { GITHUB_DOCS } from "@src/Enum";
import { t } from "@src/i18n/Locale";

export function documentation(desc: string, file: string): DocumentFragment {
    return createFragment(fragment => {
        fragment.appendText(desc + " ");
        fragment.createEl("a", { text: t("documentation"), href: GITHUB_DOCS + file });
    });
}
