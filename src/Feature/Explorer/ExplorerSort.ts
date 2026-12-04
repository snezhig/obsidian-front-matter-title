import { inject, injectable, named } from "inversify";
import SI from "../../../config/inversify.types";
import LoggerInterface from "../../Components/Debug/LoggerInterface";
import { TFileExplorerItem, TFileExplorerView, TFolder } from "obsidian";
import { Feature } from "@src/Enum";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import FeatureService from "../FeatureService";
import { FunctionReplacerFactory } from "@config/inversify.factory.types";
import { resolveExplorerTitle } from "./resolveExplorerTitle";

@injectable()
export default class ExplorerSort {
    private readonly resolver: ResolverInterface;

    constructor(
        @inject(SI.logger)
        @named("explorer:feature:sort")
        private logger: LoggerInterface,
        @inject(SI["feature:service"])
        service: FeatureService,
        @inject(SI["factory:replacer"])
        private readonly replacerFactory: FunctionReplacerFactory<
            TFileExplorerView,
            "getSortedFolderItems",
            ExplorerSort
        >
    ) {
        this.resolver = service.createResolver(Feature.Explorer);
    }

    public attach(view: TFileExplorerView, indexNoteName: string | null) {
        const replacer = this.replacerFactory(
            view,
            "getSortedFolderItems",
            this,
            function (this: TFileExplorerView, feature, args, vanilla) {
                return feature.getSortedFolderItems(this, args[0], indexNoteName) ?? vanilla.apply(this, args);
            }
        );
        replacer?.enable();
        return replacer;
    }

    private isSortSupported(sort: string): boolean {
        return ["alphabeticalReverse", "alphabetical"].includes(sort);
    }

    private isAsc(order: string): boolean {
        return order === "alphabetical";
    }

    private getSortedFolderItems(
        view: TFileExplorerView,
        folder: TFolder,
        indexNoteName: string | null
    ): TFileExplorerItem[] | null {
        if (!view?.fileItems) {
            this.logger.log("Explorer view has no fileItems (Obsidian API changed). Skipped.");
            return null;
        }
        const sortOrder = view.sortOrder;

        if (!this.isSortSupported(sortOrder)) {
            this.logger.log(`Sort is ${sortOrder}. Skipped.`);
            return;
        }
        if (!(folder instanceof TFolder)) {
            this.logger.log("File is not TFolder. Why? Skipped.");
            return;
        }

        const children = folder.children.slice();
        const result = [];
        children.sort((a, b) => {
            const i = a instanceof TFolder;
            const r = b instanceof TFolder;
            let k;
            if (i && !r) {
                k = -1;
            } else if (!i && r) {
                k = 1;
            } else {
                const at = resolveExplorerTitle(a, this.resolver, indexNoteName) ?? a.name;
                const bt = resolveExplorerTitle(b, this.resolver, indexNoteName) ?? b.name;
                k = at.localeCompare(bt);
                k = this.isAsc(sortOrder) ? k : -k;
            }
            return k;
        });

        for (const child of children) {
            const f = view.fileItems[child.path];
            f && result.push(f);
        }
        return result;
    }
}
