import { injectable } from "inversify";
import type { MarkdownViewExt } from "obsidian";

interface TitleBinding {
    original: HTMLElement;
    fake: HTMLElement;
    events: string[];
    inlineTitleView?: MarkdownViewExt;
    observer?: MutationObserver;
}

@injectable()
export default class FakeTitleElementService {
    private readonly attr = {
        fake: "ofmt-fake-id",
        original: "ofmt-original-id",
    };
    private elements = new Map<string, TitleBinding>();

    //TODO: add logs for events
    private events = {
        click: (e: Event) => {
            const id = this.extractId(e.target);
            this.setVisible(id, false).getOriginal(id).focus();
        },
        blur: (e: Event) => this.setVisible(this.extractId(e.target), true),
        hover: (e: Event) => this.setVisible(this.extractId(e.target), false),
        out: (e: Event) => this.setVisible(this.extractId(e.target), true),
    };

    removeExcept(id: string | string[]) {
        const ids = Array.isArray(id) ? id : [id];
        for (const key of Array.from(this.elements.keys())) {
            if (!ids.includes(key)) {
                // Go through remove() so the original title is made visible again.
                // Dropping the fake on its own leaves the original hidden and the
                // note ends up with no title at all (#285).
                this.remove(key);
            }
        }
    }

    remove(id: string): void {
        if (!this.has(id)) {
            return;
        }
        const { fake, events, original, observer, inlineTitleView } = this.elements.get(id);
        observer?.disconnect();
        // Restore Obsidian's own display value, including a hidden tab title.
        if (inlineTitleView?.getInlineTitleShown?.() === false) original.style.setProperty("display", "none");
        else this.show(original);
        events.forEach(e => {
            if (e === "click") {
                // bindClick() listens for "blur", not "click", on the original.
                // Passing the wrong name here left the handler attached, so every
                // create/remove cycle stacked another listener on the same element.
                original.removeEventListener("blur", this.events.blur);
            }
            if (e === "hover") {
                original.removeEventListener("mouseout", this.events.out);
            }
        });
        original.removeAttribute(this.attr.original);
        fake.remove();
        this.elements.delete(id);
    }

    removeAll(): void {
        Array.from(this.elements.keys()).forEach(e => this.remove(e));
    }

    getOrCreate<T extends HTMLElement>({
        original,
        title,
        id,
        events = [],
        inlineTitleView,
    }: {
        original: HTMLElement;
        title: string;
        id: string;
        events?: ("click" | "hover")[];
        inlineTitleView?: MarkdownViewExt;
    }): { created: boolean; element: T } {
        const container = original?.parentElement;
        if (!container) {
            return;
        }
        const previous = this.elements.get(id);
        if (previous && (previous.original !== original || previous.fake.parentElement !== container)) {
            // A mode change can replace the original or discard its fake. Remove
            // the old binding before reusing the view's id, including its listeners.
            this.remove(id);
        }
        let element = this.find(container, id) as T;
        if (element) {
            element.setText(title);
            return { created: false, element };
        }

        element = createEl(original.tagName.toLowerCase() as keyof HTMLElementTagNameMap) as T;
        element.className = original.className;
        element.setText(title);
        element.setAttribute(this.attr.fake, id);
        element.tabIndex = -1;
        original.setAttribute(this.attr.original, id);
        const binding: TitleBinding = { original, fake: element, events: [...events], inlineTitleView };
        this.elements.set(id, binding);

        if (inlineTitleView) {
            // Obsidian 1.16 toggles the view's show-inline-title class and the
            // filename's display together, even without a layout change (#313).
            const root = inlineTitleView.containerEl;
            const Observer = root.ownerDocument.defaultView?.MutationObserver ?? MutationObserver;
            binding.observer = new Observer(() => {
                this.setVisible(id, !original.isActiveElement());
            });
            binding.observer.observe(root, { attributes: true, attributeFilter: ["class"] });
        }

        if (events.includes("click")) {
            this.bindClick(id);
        }
        if (events.includes("hover")) {
            this.bindHover(id);
        }

        container.insertBefore(element, original);
        this.hide(element);

        return { created: true, element };
    }

    public setVisible(id: string, visible: boolean): this {
        if (this.elements.has(id)) {
            const { fake, original, inlineTitleView } = this.elements.get(id);
            const hidden = inlineTitleView?.getInlineTitleShown?.() === false;
            visible || hidden ? this.hide(original) : this.show(original);
            visible && !hidden ? this.show(fake) : this.hide(fake);
        }
        return this;
    }

    // Hide via an inline `display:none !important` instead of the `hidden`
    // attribute. The UA rule `[hidden]{display:none}` has the lowest priority,
    // so any theme/snippet with a `.inline-title{display:…}` rule un-hides the
    // original title and the filename shows alongside our title (#280, #234,
    // #123). An important inline declaration wins the cascade against any
    // author selector, keeping exactly one title visible.
    private hide(el: HTMLElement): void {
        el.style.setProperty("display", "none", "important");
    }

    private show(el: HTMLElement): void {
        el.style.removeProperty("display");
    }

    private extractId(e: any): string | null {
        if (e instanceof HTMLElement) {
            return e.getAttribute(this.attr.fake) ?? e.getAttribute(this.attr.original);
        }
        return null;
    }

    private getOriginal(id: string): HTMLElement | null {
        return this.elements.get(id)?.original ?? null;
    }

    private has(id: string): boolean {
        return this.elements.has(id);
    }

    private bindClick(id: string): void {
        if (this.has(id)) {
            const { fake, original } = this.elements.get(id);
            fake.addEventListener("click", this.events.click);
            fake.addEventListener("focus", this.events.click);
            original.addEventListener("blur", this.events.blur);
        }
    }

    private bindHover(id: string): void {
        if (this.has(id)) {
            const { fake, original } = this.elements.get(id);
            fake.addEventListener("mouseover", this.events.hover);
            original.addEventListener("mouseout", this.events.out);
        }
    }

    private find(container: HTMLElement, id: string): HTMLElement | null {
        for (const node of Array.from(container.children)) {
            const cId = node.getAttribute(this.attr.fake);
            if (id === cId && node.instanceOf(HTMLElement)) {
                return node;
            }
        }
        return null;
    }
}
