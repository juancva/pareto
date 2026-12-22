import { describe, it, expect } from "vitest";
import {
  formatDate,
  formatDateLong,
  formatDateTime,
  formatExactDateTime,
} from "../src/format-date";

describe("formatDate", () => {
  it("formats a valid ISO string", () => {
    expect(formatDate("2026-01-05T12:00:00.000Z", "UTC")).toMatch(/Jan\s+5,\s+2026/);
  });

  it("formats a valid Date object", () => {
    const d = new Date("2026-06-15T00:00:00.000Z");
    expect(formatDate(d, "UTC")).toMatch(/Jun|2026/);
  });

  it("returns empty string for null", () => {
    expect(formatDate(null, "UTC")).toBe("");
  });

  it("returns empty string for undefined", () => {
    expect(formatDate(undefined, "UTC")).toBe("");
  });

  it("returns empty string for an invalid string", () => {
    expect(formatDate("not-a-date", "UTC")).toBe("");
  });

  it("returns empty string for NaN numeric input", () => {
    expect(formatDate(NaN, "UTC")).toBe("");
  });

  it("does NOT return Jan 1, 1970 for invalid input", () => {
    expect(formatDate("garbage", "UTC")).not.toMatch(/1970/);
  });
});

describe("formatDateLong", () => {
  it("formats a valid ISO string with long month", () => {
    expect(formatDateLong("2026-01-05T12:00:00.000Z", "UTC")).toMatch(/January/);
  });

  it("returns empty string for null", () => {
    expect(formatDateLong(null, "UTC")).toBe("");
  });

  it("returns empty string for undefined", () => {
    expect(formatDateLong(undefined, "UTC")).toBe("");
  });

  it("returns empty string for invalid string", () => {
    expect(formatDateLong("invalid", "UTC")).toBe("");
  });
});

describe("formatExactDateTime", () => {
  it("tells apart two events of the same minute", () => {
    expect(formatExactDateTime("2026-01-05T14:30:07.000Z", "UTC")).toMatch(
      /^Mon, Jan 5, 2026, 2:30:07.PM$/,
    );
    expect(formatExactDateTime(null, "UTC")).toBe("");
  });
});

describe("formatDateTime", () => {
  it("formats a valid ISO string with date and time", () => {
    const result = formatDateTime("2026-01-05T14:30:00.000Z", "UTC");
    expect(result).toMatch(/Jan/);
    expect(result).toMatch(/2026/);
  });

  it("returns empty string for null", () => {
    expect(formatDateTime(null, "UTC")).toBe("");
  });

  it("returns empty string for undefined", () => {
    expect(formatDateTime(undefined, "UTC")).toBe("");
  });

  it("returns empty string for NaN", () => {
    expect(formatDateTime(NaN, "UTC")).toBe("");
  });

  it("returns empty string for invalid string", () => {
    expect(formatDateTime("not-a-date", "UTC")).toBe("");
  });
});

describe("time zone", () => {
  const nextDayInUtc = "2026-01-06T02:30:00.000Z";

  it("gives the calendar day of the zone it receives, not of the machine", () => {
    expect(formatDate(nextDayInUtc, "UTC")).toBe("Jan 6, 2026");
    expect(formatDate(nextDayInUtc, "America/Bogota")).toBe("Jan 5, 2026");
    expect(formatDateLong(nextDayInUtc, "America/Bogota")).toBe("January 5, 2026");
    expect(formatDateTime(nextDayInUtc, "America/Bogota")).toMatch(/^Jan 5, 2026, 9:30.PM$/);
  });
});
