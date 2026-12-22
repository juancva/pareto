import { describe, expect, it } from "vitest";
import { formatRelativeTime, formatUpdatedAtPhrase } from "../src/format-updated-at";
import { formatDateLong } from "../src/format-date";

describe("formatDateLong", () => {
  it("uses long month name", () => {
    expect(formatDateLong("2026-01-05T12:00:00.000Z", "UTC")).toMatch(/January/);
  });
});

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

describe("formatUpdatedAtPhrase", () => {
  it("returns null for null or empty", () => {
    expect(
      formatUpdatedAtPhrase(null, { mode: "absolute", layout: "admin", timeZone: "UTC" }),
    ).toBeNull();
    expect(
      formatUpdatedAtPhrase("  ", { mode: "absolute", layout: "admin", timeZone: "UTC" }),
    ).toBeNull();
  });

  it("returns null for invalid ISO", () => {
    expect(
      formatUpdatedAtPhrase("invalid", { mode: "absolute", layout: "admin", timeZone: "UTC" }),
    ).toBeNull();
  });

  it("admin absolute with author", () => {
    const s = formatUpdatedAtPhrase("2026-03-10T18:30:00.000Z", {
      mode: "absolute",
      layout: "admin",
      timeZone: "UTC",
      updatedBy: "Ada",
      now: new Date("2026-03-15T12:00:00.000Z"),
    });
    expect(s).toMatch(/^Last updated by Ada on Mar 10, 2026,/);
  });

  it("admin absolute without author", () => {
    const s = formatUpdatedAtPhrase("2026-03-10T18:30:00.000Z", {
      mode: "absolute",
      layout: "admin",
      timeZone: "UTC",
      now: new Date("2026-03-15T12:00:00.000Z"),
    });
    expect(s).toMatch(/^Last updated on Mar 10, 2026,/);
  });

  it("public layout with dateLong", () => {
    const s = formatUpdatedAtPhrase("2026-03-10T12:00:00.000Z", {
      mode: "absolute",
      absolutePreset: "dateLong",
      layout: "public",
      timeZone: "UTC",
      now: new Date("2026-03-15T12:00:00.000Z"),
    });
    expect(s).toMatch(/^Last updated: \w+ \d+, 2026$/);
  });

  it("auto uses relative inside threshold", () => {
    const now = new Date("2026-06-15T14:00:00.000Z");
    const then = new Date("2026-06-15T12:00:00.000Z");
    const s = formatUpdatedAtPhrase(then.toISOString(), {
      mode: "auto",
      layout: "admin",
      timeZone: "UTC",
      now,
      thresholdDays: 7,
    });
    expect(s).toMatch(/^Last updated /);
    expect(s).toMatch(/hour/);
  });

  it("auto uses absolute outside threshold", () => {
    const now = new Date("2026-06-15T14:00:00.000Z");
    const then = new Date("2026-01-01T12:00:00.000Z");
    const s = formatUpdatedAtPhrase(then.toISOString(), {
      mode: "auto",
      layout: "admin",
      timeZone: "UTC",
      now,
      thresholdDays: 7,
    });
    expect(s).toMatch(/^Last updated on Jan 1, 2026,/);
  });
});
