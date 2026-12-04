import { OutgoingLink } from "obsidian";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import ObsidianFacade from "../../Obsidian/ObsidianFacade";

export default class OutgoingLinkTitles {
    private observer: MutationObserver;
    private linkpaths = new WeakMap<Element, string>();

    constructor(private pane: OutgoingLink, private resolver: ResolverInterface, private facade: ObsidianFacade) {
        this.observer = new MutationObserver(records => {
            if (
                records.some(record => Array.from(record.addedNodes).some(node => node.nodeType === Node.ELEMENT_NODE))
            ) {
                this.refresh();
            }
        });
        this.observer.observe(pane.unlinkedDom.el, { subtree: true, childList: true });
        if (pane.outgoingLinkDom?.el) {
            this.observer.observe(pane.outgoingLinkDom.el, { subtree: true, childList: true });
        }
    }

    public refresh(restore = false): void {
        this.refreshLinks(restore);
        const { unlinkedDom, unlinkedDomInfo } = this.pane;
        // The result belongs to the source note. Each match lists its own possible
        // destinations, in the same order as the native link buttons.
        for (const result of unlinkedDom.resultDomLookup.values()) {
            for (const match of result.vChildren.children) {
                const files = unlinkedDomInfo.get(match)?.files;
                if (!files || (!restore && !unlinkedDom.el.contains(match.el))) {
                    continue;
                }
                match.el.querySelectorAll(".search-result-file-match-destination-file-name").forEach((label, index) => {
                    const file = files[index];
                    if (file) {
                        const title = (restore ? null : this.resolver.resolve(file.path)) ?? file.basename;
                        if (label.textContent !== title) {
                            label.textContent = title;
                        }
                    }
                });
            }
        }
    }

    private refreshLinks(restore: boolean): void {
        const dom = this.pane.outgoingLinkDom;
        for (const row of dom?.vChildren?.children ?? []) {
            if (!restore && !dom.el.contains(row.el)) {
                continue;
            }
            // Only file links display the linkpath as the main label. Other rows
            // display a heading, block ID or unresolved target.
            if (!row.el.querySelector(".tree-item-icon .lucide-link")) {
                continue;
            }
            const label = row.el.querySelector(".tree-item-inner-text");
            if (!label) {
                continue;
            }
            const linkpath = this.linkpaths.get(label) ?? label.textContent;
            const file = restore ? null : this.facade.getFirstLinkpathDest(linkpath, row.sourcePath);
            const title = (file?.extension === "md" ? this.resolver.resolve(file.path) : null) ?? linkpath;
            if (label.textContent !== title) {
                this.linkpaths.set(label, linkpath);
                label.textContent = title;
            }
        }
    }

    public disable(): void {
        this.observer.disconnect();
        this.refresh(true);
    }
}
