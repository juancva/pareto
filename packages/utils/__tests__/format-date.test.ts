/**
 * Unit tests for packages/utils/src/format-date.ts.
 * P2: utility, happy path + invalid-input branches + boundary values.
 */

import { describe, it, expect } from "vitest";
import { formatDate, formatDateLong, formatTime, formatDateTime } from "../src/format-date";

describe("formatDate", () => {
  it("formats a valid ISO string", () => {
    expect(formatDate("2026-01-05T12:00:00.000Z")).toMatch(/Jan\s+5,\s+2026/);
  });

  it("formats a valid Date object", () => {
    const d = new Date("2026-06-15T00:00:00.000Z");
    expect(formatDate(d)).toMatch(/Jun|2026/);
  });

  it("returns empty string for null", () => {
    expect(formatDate(null)).toBe("");
  });

  it("returns empty string for undefined", () => {
    expect(formatDate(undefined)).toBe("");
  });

  it("returns empty string for an invalid string", () => {
    expect(formatDate("not-a-date")).toBe("");
  });

  it("returns empty string for NaN numeric input", () => {
    expect(formatDate(NaN)).toBe("");
  });

  it("does NOT return Jan 1, 1970 for invalid input", () => {
    expect(formatDate("garbage")).not.toMatch(/1970/);
  });
});

describe("formatDateLong", () => {
  it("formats a valid ISO string with long month", () => {
    expect(formatDateLong("2026-01-05T12:00:00.000Z")).toMatch(/January/);
  });

  it("returns empty string for null", () => {
    expect(formatDateLong(null)).toBe("");
  });

  it("returns empty string for undefined", () => {
    expect(formatDateLong(undefined)).toBe("");
  });

  it("returns empty string for invalid string", () => {
    expect(formatDateLong("invalid")).toBe("");
  });
});

describe("formatTime", () => {
  it("formats a valid Date as time", () => {
    const result = formatTime("2026-01-05T14:30:00.000Z");
    expect(result).toMatch(/\d+:\d{2}\s*(AM|PM)/i);
  });

  it("returns empty string for null", () => {
    expect(formatTime(null)).toBe("");
  });

  it("returns empty string for undefined", () => {
    expect(formatTime(undefined)).toBe("");
  });

  it("returns empty string for invalid string", () => {
    expect(formatTime("bad")).toBe("");
  });
});

describe("formatDateTime", () => {
  it("formats a valid ISO string with date and time", () => {
    const result = formatDateTime("2026-01-05T14:30:00.000Z");
    expect(result).toMatch(/Jan/);
    expect(result).toMatch(/2026/);
  });

  it("returns empty string for null", () => {
    expect(formatDateTime(null)).toBe("");
  });

  it("returns empty string for undefined", () => {
    expect(formatDateTime(undefined)).toBe("");
  });

  it("returns empty string for NaN", () => {
    expect(formatDateTime(NaN)).toBe("");
  });

  it("returns empty string for invalid string", () => {
    expect(formatDateTime("not-a-date")).toBe("");
  });
});
