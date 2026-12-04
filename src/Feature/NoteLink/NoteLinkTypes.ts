import type { Pos } from "obsidian";

export type NoteLinkChange = { position: Pos; original: string; replace: string };

export enum NoteLinkStrategy {
    OnlyEmpty = "onlyEmpty",
    All = "all",
}
