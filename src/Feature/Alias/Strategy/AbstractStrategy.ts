import { inject, injectable } from "inversify";
import SI from "@config/inversify.types";
import Alias from "@src/Feature/Alias/Alias";
import { StrategyInterface } from "../Interfaces";
import FeatureService from "../../FeatureService";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import { Feature } from "@src/Enum";

@injectable()
export default abstract class AbstractStrategy implements StrategyInterface {
    private resolver: ResolverInterface;

    constructor(
        @inject(SI["feature:service"])
        private service: FeatureService
    ) {
        this.resolver = service.createResolver(Feature.Alias);
    }

    process(alias: Alias, path: string): void {
        const title = this.resolver.resolve(path);
        const basename = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");
        // Obsidian already finds a note by its filename, so the same alias would only duplicate it.
        if (title && title !== basename) {
            this.modify(alias, title);
        }
    }

    protected abstract modify(alias: Alias, title: string): void;
}
