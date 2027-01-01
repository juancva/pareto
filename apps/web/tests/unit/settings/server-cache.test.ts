// @vitest-environment node

import { beforeEach, expect, it, vi } from "vitest";

const { stored } = vi.hoisted(() => ({
  stored: new Map<string, { reply: unknown; tags: string[] }>(),
}));

vi.mock("next/cache", () => ({
  unstable_cache:
    (load: (...args: unknown[]) => unknown, key: string[], { tags }: { tags: string[] }) =>
    async (...args: unknown[]) => {
      const entry = JSON.stringify([key, args]);
      if (!stored.has(entry)) stored.set(entry, { reply: await load(...args), tags });
      return stored.get(entry)?.reply;
    },
  updateTag: (tag: string) => {
    for (const [entry, { tags }] of stored) if (tags.includes(tag)) stored.delete(entry);
  },
}));

import { serverCache } from "@/lib/server-cache";

beforeEach(() => stored.clear());

it("keeps each reply until its own cache is cleared", async () => {
  let saved = "old";
  const pages = serverCache("pages", async (slug: string) => `${saved} ${slug}`);
  const settings = serverCache("settings", async () => saved);
  await Promise.all([pages.read("terms"), pages.read("privacy"), settings.read()]);

  saved = "new";
  expect(await pages.read("terms")).toBe("old terms");
  pages.clear();
  expect(await pages.read("terms")).toBe("new terms");
  expect(await pages.read("privacy")).toBe("new privacy");
  expect(await settings.read()).toBe("old");
});
