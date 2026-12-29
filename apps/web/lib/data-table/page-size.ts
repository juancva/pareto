import { createParser, parseAsInteger, parseAsNumberLiteral } from "nuqs/server";

export const PAGE_SIZE_OPTIONS = [10, 20, 30, 50] as const;

export const parseAsPageSize = parseAsNumberLiteral<number>(PAGE_SIZE_OPTIONS).withDefault(
  PAGE_SIZE_OPTIONS[0],
);

const LAST_PAGE = 1_000_000;

export const parseAsPage = createParser({
  parse: (text) => {
    const page = parseAsInteger.parse(text);
    return page !== null && page >= 1 && page <= LAST_PAGE ? page : null;
  },
  serialize: String,
}).withDefault(1);
