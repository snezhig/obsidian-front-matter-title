import {
    AppExt,
    MetadataCacheExt,
    prepareFuzzySearch,
    QuickSwitcherModal,
    QuickSwitcherSuggestion,
    sortSearchResults,
    TFile,
} from "obsidian";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import FunctionReplacer from "@src/Utils/FunctionReplacer";

export default class QuickSwitcherSearch {
    constructor(
        private app: AppExt,
        private resolver: ResolverInterface
    ) {}

    createReplacer() {
        const modal = this.app.internalPlugins.getPluginById?.("switcher")?.instance?.QuickSwitcherModal;
        if (!modal) return null;

        return FunctionReplacer.tryCreate(modal.prototype, "getSuggestions", this, function (search, [query], vanilla) {
            const results: ReturnType<QuickSwitcherModal["getSuggestions"]> = vanilla.call(this, query);
            query = query.trim();
            if (!query) return results; // The empty query shows recent files in their original order.
            return Array.isArray(results)
                ? search.addTitles(query, results)
                : results.then(items => search.addTitles(query, items));
        });
    }

    private addTitles(query: string, native: QuickSwitcherSuggestion[]): QuickSwitcherSuggestion[] {
        const search = prepareFuzzySearch(query);
        const titles = new Map<TFile, QuickSwitcherSuggestion>();
        // The Suggest resolver caches both hits and misses and updates them on metadata and vault events.
        for (const file of this.app.vault.getMarkdownFiles()) {
            const alias = this.resolver.resolve(file.path);
            const match = alias && search(alias);
            if (!match) continue;

            const downranked = (this.app.metadataCache as MetadataCacheExt).isUserIgnored(file.path);
            if (downranked) match.score -= 10; // Same penalty as native filename and alias matches.
            titles.set(file, { type: "alias", file, alias, match, downranked });
        }
        if (!titles.size) return native;

        const results = native.filter(item => {
            if (item.type !== "file" && item.type !== "alias") return true;
            const title = titles.get(item.file);
            if (!title) return true;
            // Keep the strongest match per file, including its ranking and highlight ranges.
            if (item.match.score > title.match.score) titles.set(item.file, item);
            return false;
        });
        for (const title of titles.values()) results.push(title);
        sortSearchResults(results);
        return results;
    }
}
