import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { saveVersioned, useEditVersion } from "../src/index";

describe("useEditVersion", () => {
  const start = () =>
    renderHook(({ latest, isDirty }) => useEditVersion(latest, isDirty), {
      initialProps: { latest: "v1", isDirty: false },
    });

  it("follows the latest version until the edit starts, and again after it ends", () => {
    const { result, rerender } = start();
    rerender({ latest: "v2", isDirty: false });
    expect(result.current.version).toBe("v2");
    rerender({ latest: "v2", isDirty: true });
    rerender({ latest: "v3", isDirty: true });
    expect(result.current.version).toBe("v2");
    rerender({ latest: "v3", isDirty: false });
    expect(result.current.version).toBe("v3");
  });

  it("continues from its own save when the person kept typing", () => {
    const { result, rerender } = start();
    rerender({ latest: "v1", isDirty: true });
    act(() => result.current.continueFrom("v2"));
    rerender({ latest: "v3", isDirty: true });
    expect(result.current.version).toBe("v2");
  });
});

describe("saveVersioned", () => {
  const queryKey = ["pages"];
  const terms = { slug: "terms", text: "old", updatedAt: "v1" };
  const privacy = { slug: "privacy", text: "old", updatedAt: "v1" };
  const saved = { slug: "terms", text: "new", updatedAt: "v2" };

  async function cacheAfterSave(cached: unknown, expectedUpdatedAt: string | null) {
    const client = new QueryClient();
    if (cached !== undefined) client.setQueryData(queryKey, cached);
    const save = { queryKey, idField: "slug", expectedUpdatedAt, save: async () => saved } as const;
    expect(await saveVersioned(client, save)).toEqual(saved);
    return client.getQueryData(queryKey);
  }

  it.each([
    ["the row it edited, and no other of the same date", [terms, privacy], "v1", [saved, privacy]],
    ["a single row", terms, "v1", saved],
    ["the fields it did not save", [{ ...terms, role: "a" }], "v1", [{ ...saved, role: "a" }]],
    ["a first save", [privacy], null, [privacy, saved]],
  ])("puts in the cache %s", async (_what, cached, expected, after) => {
    expect(await cacheAfterSave(cached, expected)).toEqual(after);
  });

  it.each([
    ["a newer row", [{ ...terms, updatedAt: "v3" }], "v1"],
    ["a newer row that arrived during a first save", [{ ...terms, updatedAt: "v3" }], null],
    ["a list without the row", [privacy], "v1"],
    ["an empty cache", undefined, "v1"],
    ["a row that does not exist", null, "v1"],
  ])("leaves %s as it was", async (_what, cached, expected) => {
    const before = structuredClone(cached);
    expect(await cacheAfterSave(cached, expected)).toEqual(before);
  });
});
