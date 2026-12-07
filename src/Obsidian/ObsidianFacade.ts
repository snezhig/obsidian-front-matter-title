import {
    AppExt,
    CachedMetadata,
    LinkCache,
    TFile,
    View,
    WorkspaceExt,
    WorkspaceInterface,
    WorkspaceLeaf,
    WorkspaceParent,
} from "obsidian";
import { Leaves } from "../Enum";

export default class ObsidianFacade {
    constructor(private app: AppExt) {}

    public isInternalPluginEnabled(id: string): boolean {
        return this.app.internalPlugins.getEnabledPluginById(id) !== null;
    }

    public getTFile(path: string): TFile | null {
        const file = this.app.vault.getAbstractFileByPath(path);
        return file instanceof TFile ? file : null;
    }

    public getFileContent(file: TFile): Promise<string> {
        return this.app.vault.cachedRead(file);
    }

    public modifyFile(file: TFile, c: string): Promise<void> {
        return this.app.vault.modify(file, c);
    }

    public getFileCache(path: string): CachedMetadata | null {
        return this.app.metadataCache.getCache(path);
    }

    public getFileLinksCache(path: string): LinkCache[] {
        return this.getFileCache(path)?.links ?? [];
    }

    /**
     * Paths of the notes that contain a resolved link pointing at the given path.
     */
    public getBacklinkPaths(path: string): string[] {
        const resolved = this.app.metadataCache.resolvedLinks ?? {};
        return Object.keys(resolved).filter(source => source !== path && resolved[source]?.[path] > 0);
    }

    public getLeavesOfType<T extends WorkspaceLeaf = WorkspaceLeaf>(type: string): T[] {
        return this.app.workspace.getLeavesOfType(type) as T[];
    }

    public getViewsOfType<T extends View = View>(type: Leaves): T[] {
        return this.getLeavesOfType(type).map(e => e.view) as T[];
    }

    public getFirstLinkpathDest(linkpath: string, from: string): TFile | null {
        return this.app.metadataCache.getFirstLinkpathDest(linkpath, from);
    }

    // workspace.activeLeaf is deprecated; getActiveViewOfType is the supported way
    // to reach the same leaf. Fall back to the most recent one when no view is
    // active, so callers still get a leaf instead of null.
    public getActiveLeaf(): WorkspaceLeaf | null {
        const workspace = this.app.workspace;
        return workspace?.getActiveViewOfType(View)?.leaf ?? workspace?.getMostRecentLeaf() ?? null;
    }

    public getActiveFile(): TFile | null {
        return this.app.workspace?.getActiveFile() ?? null;
    }

    public getWorkspace(): WorkspaceInterface {
        return this.app.workspace as WorkspaceExt;
    }

    public getMostRecentLeaf(root?: WorkspaceParent): WorkspaceLeaf | null {
        return this.app.workspace.getMostRecentLeaf(root);
    }

    public getAppTitle(text: string = null): string {
        return this.app.getAppTitle(text);
    }
}
