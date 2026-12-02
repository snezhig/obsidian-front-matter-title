import { TFileExplorerItem } from "obsidian";
import { ResolverInterface } from "@src/Resolver/Interfaces";
import { injectable } from "inversify";
import { resolveExplorerTitle } from "./resolveExplorerTitle";

@injectable()
export class ExplorerFileItemMutator {
    constructor(
        private readonly item: TFileExplorerItem,
        private readonly resolver: ResolverInterface,
        private readonly indexNoteName: string | null = null
    ) {
        item.updateTitle = this.updateTitle.bind(this);
        item.startRename = this.startRename.bind(this);
    }

    public destroy() {
        this.item.updateTitle = this.getProto().updateTitle;
        this.item.startRename = this.getProto().startRename;
    }

    private getProto(): TFileExplorerItem {
        return Object.getPrototypeOf(this.item);
    }

    private updateTitle() {
        if (this.item.view?.fileBeingRenamed === this.item.file) {
            return;
        }
        this.getProto().updateTitle.call(this.item);
        const title = resolveExplorerTitle(this.item.file, this.resolver, this.indexNoteName);
        title?.length > 0 && this.item.innerEl.setText(title);
    }

    private startRename() {
        this.item.innerEl.setText(this.item.getTitle());
        return this.getProto().startRename.call(this.item);
    }
}
