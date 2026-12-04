import { SearchDOM, TFile } from "obsidian";
import { ResolverInterface } from "../Resolver/Interfaces";
import FunctionReplacer from "./FunctionReplacer";

export default class ResultDomWrapper {
    private replacer: FunctionReplacer<SearchDOM, "addResult", ResultDomWrapper> = null;

    private originalLabels = new WeakMap<Element, string>();

    constructor(private resolver: ResolverInterface, dom: SearchDOM) {
        this.replacer = FunctionReplacer.tryCreate(dom, "addResult", this, (self, defaultArgs, vanilla) => {
            const c = vanilla.call(dom, ...defaultArgs);
            const file = defaultArgs[0];
            self.processLookupItem(file, c);
            return c;
        });
        if (!this.replacer) {
            return;
        }
        this.replacer.enable();
        this.process();
    }

    public disable(): void {
        this.replacer?.disable();
        this.process();
        this.replacer = null;
    }

    private process(): void {
        const lookup = this.replacer?.getTarget()?.resultDomLookup ?? new Map();
        for (const [file, item] of lookup) {
            this.processLookupItem(file, item);
        }
    }

    private processLookupItem(file: TFile, item: any): void {
        if (file.extension !== "md") {
            return;
        }
        const node = item?.containerEl?.firstElementChild?.find(".tree-item-inner");
        if (!node) {
            return;
        }
        const current = node.getText();
        const enabled = this.replacer.isEnabled();
        const text = enabled ? this.resolver.resolve(file.path) ?? file.basename : this.originalLabels.get(node);
        if (text !== undefined && current !== text) {
            if (enabled && !this.originalLabels.has(node)) {
                this.originalLabels.set(node, current);
            }
            node.setText(text);
        }
    }
}
