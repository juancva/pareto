import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateLong,
  formatDateTime,
  formatExactDateTime,
} from "../src/format-date";

const nextDayInUtc = "2026-01-06T02:30:07.000Z";
const withPlainSpaces = (text: string) => text.replaceAll("\u202f", " ");

describe.each([
  ["formatDate", formatDate, "Jan 6, 2026", "Jan 5, 2026"],
  ["formatDateLong", formatDateLong, "January 6, 2026", "January 5, 2026"],
  ["formatDateTime", formatDateTime, "Jan 6, 2026, 2:30 AM", "Jan 5, 2026, 9:30 PM"],
  [
    "formatExactDateTime",
    formatExactDateTime,
    "Tue, Jan 6, 2026, 2:30:07 AM",
    "Mon, Jan 5, 2026, 9:30:07 PM",
  ],
])("%s", (_name, format, inUtc, inBogota) => {
  it("gives the day of the zone it receives, not of the machine", () => {
    expect(withPlainSpaces(format(nextDayInUtc, "UTC"))).toBe(inUtc);
    expect(withPlainSpaces(format(new Date(nextDayInUtc), "America/Bogota"))).toBe(inBogota);
  });

  it.each([null, undefined, "not-a-date", NaN])("shows nothing for %s, not 1970", (value) => {
    expect(format(value, "UTC")).toBe("");
  });
});
