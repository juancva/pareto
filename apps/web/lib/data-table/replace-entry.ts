import type { Options } from "nuqs";

export type UrlEntryOptions = Pick<Options, "history">;

export const REPLACE_ENTRY: UrlEntryOptions = { history: "replace" };
