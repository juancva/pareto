import { parseAsStringLiteral, type inferParserType } from "nuqs/server";

export const parseAsSortDirection = parseAsStringLiteral(["asc", "desc"]).withDefault("desc");

export type SortDirection = inferParserType<typeof parseAsSortDirection>;
