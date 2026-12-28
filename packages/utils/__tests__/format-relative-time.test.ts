import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "../src/format-relative-time";

describe("formatRelativeTime", () => {
  it("returns hours ago for a timestamp in the past", () => {
    const now = new Date("2026-06-15T14:00:00.000Z");
    const then = new Date("2026-06-15T12:00:00.000Z");
    const s = formatRelativeTime(then, { now });
    expect(s).toMatch(/hour/);
  });

  it("returns empty string for invalid input", () => {
    expect(formatRelativeTime("not-a-date")).toBe("");
  });
});
