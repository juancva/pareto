/**
 * Unit tests for lib/utils.ts cn() utility.
 * Verifies class merging via clsx + tailwind-merge.
 * P2: utility function.
 */

import { describe, it, expect } from "vitest";
import { cn } from "@blueprint/utils";

describe("cn", () => {
  it("returns a single class unchanged", () => {
    expect(cn("text-red-500")).toBe("text-red-500");
  });

  it("joins multiple classes", () => {
    expect(cn("px-4", "py-2")).toBe("px-4 py-2");
  });

  it("resolves conflicting Tailwind classes — last one wins", () => {
    // tailwind-merge deduplications: p-2 and p-4 conflict, last wins
    expect(cn("p-2", "p-4")).toBe("p-4");
    expect(cn("text-red-500", "text-blue-500")).toBe("text-blue-500");
  });

  it("filters out falsy values", () => {
    expect(cn("px-4", false, undefined, null, "py-2")).toBe("px-4 py-2");
  });

  it("handles empty string input", () => {
    expect(cn("")).toBe("");
  });

  it("returns empty string when called with no arguments", () => {
    expect(cn()).toBe("");
  });

  it("handles conditional class objects from clsx", () => {
    expect(cn({ "font-bold": true, "text-sm": false })).toBe("font-bold");
  });

  it("handles arrays of classes from clsx", () => {
    expect(cn(["px-4", "py-2"])).toBe("px-4 py-2");
  });

  it("resolves bg- conflicts across nested inputs", () => {
    expect(cn("bg-red-500", { "bg-blue-500": true })).toBe("bg-blue-500");
  });
});
