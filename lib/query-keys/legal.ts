export const legalKeys = {
  all: ["legal"] as const,
  page: (slug: string) => [...legalKeys.all, "page", slug] as const,
};
