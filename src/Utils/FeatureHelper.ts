import { Feature } from "@src/Enum";
import { injectable } from "inversify";
import { t } from "../i18n/Locale";

@injectable()
export default class FeatureHelper {
    getOrderedFeatures(): Feature[] {
        return [
            Feature.Alias,
            Feature.Explorer,
            Feature.Graph,
            Feature.Header,
            Feature.Bookmarks,
            Feature.Search,
            Feature.Suggest,
            Feature.Tab,
            Feature.InlineTitle,
            Feature.Canvas,
            Feature.Backlink,
            Feature.NoteLink,
            Feature.WindowFrame,
        ];
    }

    getDescription(feature: Feature): string {
        switch (feature) {
            case Feature.Alias:
                return t("feature.alias.desc");
            case Feature.Explorer:
                return t("feature.explorer.desc");
            case Feature.Graph:
                return t("feature.graph.desc");
            case Feature.Header:
                return t("feature.header.desc");
            case Feature.Bookmarks:
                return t("feature.bookmarks.desc");
            case Feature.Search:
                return t("feature.search.desc");
            case Feature.Suggest:
                return t("feature.suggest.desc");
            case Feature.Tab:
                return t("feature.tab.desc");
            case Feature.InlineTitle:
                return t("feature.inlineTitle.desc");
            case Feature.Canvas:
                return t("feature.canvas.desc");
            case Feature.Backlink:
                return t("feature.backlink.desc");
            case Feature.NoteLink:
                return t("feature.noteLink.desc");
            case Feature.WindowFrame:
                return t("feature.windowFrame.desc");
        }
    }

    getDocSection(feature: Feature): string | null {
        switch (feature) {
            case Feature.NoteLink:
                return "Features/NoteLink.md";
            default:
                return null;
        }
    }
}
