// @vitest-environment node
import { expect, it } from "vitest";

import { brokenRules } from "./lint-planted";

const RESTRICTED = "eslint-js(no-restricted-syntax)";
const OPENER = "packages/hooks/src/subscribe-to-broadcast.ts";
const opensChannel = `export const open = (supabase: { channel: (name: string) => void }) =>
  supabase.channel("orders");
`;

it.each([
  "apps/web/components/orders.tsx",
  "packages/hooks/src/use-orders.ts",
  "supabase/functions/orders/index.ts",
])("rejects a channel opened in %s", (filePath) => {
  expect(brokenRules(opensChannel, filePath)).toEqual([RESTRICTED]);
});

it("lets subscribeToBroadcast open a channel, and still checks its colors", () => {
  expect(brokenRules(opensChannel, OPENER)).toEqual([]);
  expect(brokenRules('export const color = "bg-red-500";\n', OPENER)).toEqual([RESTRICTED]);
});

it.each(["apps/web/components/orders.tsx", OPENER])(
  "rejects a date printed in the zone of the machine in %s",
  (filePath) => {
    const code = "export const show = (date: Date) => date.toLocaleDateString();\n";
    expect(brokenRules(code, filePath)).toEqual([RESTRICTED]);
  },
);

it.each([
  ["a path", 'location.href = "/settings";'],
  ["a path behind window", 'window.location.assign("/settings");'],
  [
    "a path that ends in a value",
    "export const open = (id: string) => location.assign(`/users/${id}`);",
  ],
  [
    "a path that starts with a value",
    "export const open = (path: string) => location.assign(`${path}/edit`);",
  ],
  [
    "a path joined to a value",
    'export const open = (id: string) => location.assign("/users/" + id);',
  ],
  ["a path behind brackets", 'location["href"] = "/settings";'],
  [
    "a path assigned later",
    'let next = "https://example.com";\nnext = "/a";\nlocation.href = next;',
  ],
  ["a path in a variable", 'const next = "/a";\ndocument.location.href = next;'],
])("rejects a full page load of %s", (_what, code) => {
  expect(brokenRules(code, "apps/web/lib/open.ts")).toEqual(["local(no-relative-location)"]);
});

it.each([
  'location.href = "https://example.com";',
  'location.href = "//cdn.example.com";',
  "const a = b;\nconst b = a;\nlocation.assign(a);",
  "export const open = (url: string) => location.assign(url);",
  'export const open = (location: { href: string }) => {\n  location.href = "/settings";\n};',
  'let next = "https://example.com";\nnext = next + "/a";\nlocation.assign(next);',
])("accepts the navigation %j", (code) => {
  expect(brokenRules(code, "apps/web/lib/open.ts")).toEqual([]);
});
