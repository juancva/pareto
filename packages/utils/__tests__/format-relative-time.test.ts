import { expect, it } from "vitest";
import { formatRelativeTime, isRecent } from "../src/format-relative-time";

const now = new Date("2026-06-15T14:00:00.000Z");

it.each([
  ["2026-06-15T14:00:00Z", "now"],
  ["2026-06-15T13:59:01Z", "59 seconds ago"],
  ["2026-06-15T13:59:00Z", "1 minute ago"],
  ["2026-06-15T13:00:00Z", "1 hour ago"],
  ["2026-06-14T15:00:00Z", "23 hours ago"],
  ["2026-06-14T14:15:00Z", "23 hours ago"],
  ["2026-06-14T14:00:00Z", "1 day ago"],
  ["2026-06-13T14:15:00Z", "1 day ago"],
  ["2026-06-05T14:00:00Z", "10 days ago"],
  ["2026-06-15T16:00:00Z", "in 2 hours"],
  ["not-a-date", ""],
])("says when %s was: %j", (value, text) => {
  expect(formatRelativeTime(value, { now })).toBe(text);
});

it.each([
  ["2026-06-08T14:00:01Z", true],
  ["2026-06-08T14:00:00Z", false],
])("counts %s as recent: %s, up to a week", (value, recent) => {
  expect(isRecent(value, now)).toBe(recent);
});
