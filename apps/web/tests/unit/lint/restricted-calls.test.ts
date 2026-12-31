// @vitest-environment node
import { expect, it } from "vitest";

import { lintPlanted } from "./lint-planted";

const RESTRICTED = "eslint-js(no-restricted-syntax)";
const RELATIVE_LOCATION = "next-js(no-location-assign-relative-destination)";
const opensChannel = `export const open = (supabase: { channel: (name: string) => void }) =>
  supabase.channel("orders");
`;
const channelPaths = [
  "apps/web/components/orders.tsx",
  "packages/hooks/lib/use-orders.ts",
  "supabase/functions/orders/index.ts",
];
const DATE = "apps/web/components/date.tsx";

const internalPages = [
  { what: "a path", code: 'location.href = "/settings";' },
  { what: "a path behind window", code: 'window.location.assign("/settings");' },
  { what: "a path behind globalThis", code: 'globalThis.location.href = "/settings";' },
  {
    what: "a path that ends in a value",
    code: "export const open = (id: string) => location.assign(`/users/${id}`);",
  },
  {
    what: "a path in an object",
    code: 'const routes = { a: "/a" };\nlocation.assign(routes.a);',
  },
  { what: "a path in a variable", code: 'const next = "/a";\ndocument.location.href = next;' },
].map((page, index) => ({ ...page, path: `apps/web/lib/internal-${index}.ts` }));
const otherNavigations = [
  'location.href = "https://example.com";',
  "export const open = (url: string) => location.assign(url);",
].map((code, index) => ({ code, path: `apps/web/lib/other-${index}.ts` }));

const KEY_LISTENER = "apps/web/components/key-listener.tsx";

const broken = lintPlanted([
  {
    path: KEY_LISTENER,
    code: 'export const listen = (act: () => void) => window.addEventListener("keydown", act);\n',
  },
  ...channelPaths.map((path) => ({ path, code: opensChannel })),
  { path: DATE, code: "export const show = (date: Date) => date.toLocaleDateString();\n" },
  ...internalPages,
  ...otherNavigations,
]);

it.each(channelPaths)("rejects a channel opened in %s", (path) => {
  expect(broken.get(path)).toEqual([RESTRICTED]);
});

it("rejects a shortcut of the app outside the catalog", () => {
  expect(broken.get(KEY_LISTENER)).toEqual([RESTRICTED]);
});

it("rejects a date printed in the zone of the machine", () => {
  expect(broken.get(DATE)).toEqual([RESTRICTED]);
});

it.each(internalPages)("rejects a full page load of $what", ({ path }) => {
  expect(broken.get(path)).toEqual([RELATIVE_LOCATION]);
});

it.each(otherNavigations)("accepts the navigation $code", ({ path }) => {
  expect(broken.get(path)).toEqual([]);
});
