import { OutgoingLink } from "obsidian";
import { ResolverInterface } from "@src/Resolver/Interfaces";

export default class OutgoingMentions {
    private observer: MutationObserver;

    constructor(
        private pane: OutgoingLink,
        private resolver: ResolverInterface
    ) {
        const container = pane.unlinkedDom.el;
        this.observer = new MutationObserver(records => {
            if (
                records.some(record => Array.from(record.addedNodes).some(node => node.nodeType === Node.ELEMENT_NODE))
            ) {
                this.refresh();
            }
        });
        this.observer.observe(container, { subtree: true, childList: true });
    }

    public refresh(restore = false): void {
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

    public disable(): void {
        this.observer.disconnect();
        this.refresh(true);
    }
}
