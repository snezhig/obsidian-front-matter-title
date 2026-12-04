export type FunctionPropertyNames<T> = { [K in keyof T]: T[K] extends (...args: any[]) => any ? K : never }[keyof T] &
    string;
export type Implementation<Target, Method extends FunctionPropertyNames<Required<Target>>, O> = (
    args: O,
    defaultArgs: Target[Method] extends (...arg: any) => any ? Parameters<Target[Method]> : unknown[],
    vanilla: Target[Method]
) => any;
export default class FunctionReplacer<Target, Method extends FunctionPropertyNames<Required<Target>>, O> {
    private ownMethod: Target[Method] | null = null;
    private enabled = false;

    public constructor(
        private target: Target,
        private method: Method,
        private args: O,
        private implementation: Implementation<Target, Method, O>
    ) {
        this.valid();
    }

    public static create<Target, Method extends FunctionPropertyNames<Required<Target>>, O>(
        target: Target,
        method: Method,
        args: O,
        implementation: Implementation<Target, Method, O>
    ) {
        return new FunctionReplacer(target, method, args, implementation);
    }

    /**
     * Fail-soft variant of {@link create}: returns null instead of throwing when
     * the target or method is missing (e.g. an Obsidian internal API changed),
     * so a single drifted API degrades one feature instead of crashing boot.
     */
    public static tryCreate<Target, Method extends FunctionPropertyNames<Required<Target>>, O>(
        target: Target,
        method: Method,
        args: O,
        implementation: Implementation<Target, Method, O>
    ): FunctionReplacer<Target, Method, O> | null {
        try {
            return new FunctionReplacer(target, method, args, implementation);
        } catch (e) {
            console.error(`[front-matter-title] cannot patch "${String(method)}", feature degraded:`, e);
            return null;
        }
    }

    public getTarget(): Target {
        return this.target;
    }

    public enable(): boolean {
        if (this.enabled) {
            return false;
        }

        const self = this;
        this.ownMethod = Object.prototype.hasOwnProperty.call(this.target, this.method)
            ? this.target[this.method]
            : null;
        this.target[this.method] = function (...args: unknown[]): unknown {
            // Other plugins can wrap an inherited method while this instance is patched.
            const vanilla = self.ownMethod ?? Reflect.get(Object.getPrototypeOf(self.target), self.method, this);
            return self.implementation.call(this, self.args, args, vanilla);
        } as unknown as Target[Method];
        this.enabled = true;
        return true;
    }

    public disable(): void {
        if (this.enabled) {
            if (this.ownMethod !== null) {
                this.target[this.method] = this.ownMethod;
            } else {
                delete this.target[this.method];
            }
            this.ownMethod = null;
            this.enabled = false;
        }
    }

    public isEnabled(): boolean {
        return this.enabled;
    }

    private valid(): void {
        if (typeof this.target[this.method] !== "function") {
            throw new Error(`Method ${this.method} is not a function`);
        }
    }
}
