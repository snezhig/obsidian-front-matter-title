import { TFileExplorerItem } from "obsidian";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import { injectable } from "inversify";
import FunctionReplacer from "@src/Utils/FunctionReplacer";
import { resolveExplorerTitle } from "./resolveExplorerTitle";

@injectable()
export class ExplorerFileItemMutator {
    private readonly updateTitle: FunctionReplacer<TFileExplorerItem, "updateTitle", null>;
    private readonly startRename: FunctionReplacer<TFileExplorerItem, "startRename", null> | null;

    constructor(item: TFileExplorerItem, resolver: ResolverInterface, indexNoteName: string | null = null) {
        this.updateTitle = FunctionReplacer.create(
            item,
            "updateTitle",
            null,
            function (this: TFileExplorerItem, _unused, args, vanilla) {
                if (this.view?.fileBeingRenamed === this.file) return;
                vanilla.apply(this, args);
                const title = resolveExplorerTitle(this.file, resolver, indexNoteName);
                if (title?.length) this.innerEl.setText(title);
            }
        );
        this.startRename =
            typeof item.startRename === "function"
                ? FunctionReplacer.create(
                      item,
                      "startRename",
                      null,
                      function (this: TFileExplorerItem, _unused, args, vanilla) {
                          this.innerEl.setText(this.getTitle());
                          return vanilla.apply(this, args);
                      }
                  )
                : null;
        this.updateTitle.enable();
        this.startRename?.enable();
    }

    public destroy(): void {
        this.updateTitle.disable();
        this.startRename?.disable();
    }
}
