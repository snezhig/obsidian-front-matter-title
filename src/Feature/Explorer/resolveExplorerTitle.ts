import { TAbstractFile, TFolder } from "obsidian";
import { ResolverInterface } from "@src/Resolver/Interfaces";

export function resolveExplorerTitle(file: TAbstractFile, resolver: ResolverInterface, indexNoteName: string | null) {
    if (!(file instanceof TFolder)) {
        return resolver.resolve(file.path);
    }
    if (!indexNoteName || file.isRoot()) {
        return null;
    }
    const note = file.vault.getFileByPath(`${file.path}/${indexNoteName}`);
    return note ? resolver.resolve(note.path) || null : null;
}
