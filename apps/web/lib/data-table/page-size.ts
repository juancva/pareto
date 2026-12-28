import { parseAsNumberLiteral } from "nuqs/server";

export const PAGE_SIZE_OPTIONS = [10, 20, 30, 50] as const;

export const parseAsPageSize = parseAsNumberLiteral<number>(PAGE_SIZE_OPTIONS).withDefault(
  PAGE_SIZE_OPTIONS[0],
);
