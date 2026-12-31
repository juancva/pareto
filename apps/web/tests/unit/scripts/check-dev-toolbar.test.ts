// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

import { filesWithToolbar } from "../../../../../scripts/check-dev-toolbar.mjs";
import { readCheckout } from "../../utils/checkout-addresses";

const PANEL = "components/dev-toolbar/dev-toolbar.tsx";
const DEVICE_FRAME = "components/dev-toolbar/device-frame.tsx";
const BROWSER_FILE = ".next/static/chunks/app.js";
const SERVER_FILE = ".next/server/app/page.js";

let web: string;
const write = (file: string, text: string) => {
  mkdirSync(dirname(join(web, file)), { recursive: true });
  writeFileSync(join(web, file), text);
};

beforeEach(() => {
  web = mkdtempSync(join(tmpdir(), "toolbar-build-"));
  for (const file of [PANEL, DEVICE_FRAME]) write(file, readCheckout(`apps/web/${file}`));
  write(BROWSER_FILE, "login()");
  write(SERVER_FILE, "login()");
});
afterEach(() => rmSync(web, { recursive: true }));

it("accepts a build without the panel", () => {
  expect(filesWithToolbar(web)).toEqual([]);
});

it.each([BROWSER_FILE, SERVER_FILE])("finds the panel in %s", (file) => {
  write(file, 'jsx("div",{"aria-label":"Dev toolbar"})');
  expect(filesWithToolbar(web)).toEqual([file]);
});

it("finds the device frame without the panel", () => {
  write(BROWSER_FILE, 'jsx(Dialog,{"aria-label":"Device view"})');
  expect(filesWithToolbar(web)).toEqual([BROWSER_FILE]);
});

it.each([".next/static", ".next/server"])("rejects a build without %s", (folder) => {
  rmSync(join(web, folder), { recursive: true });
  expect(() => filesWithToolbar(web)).toThrow(folder);
});

it.each([PANEL, DEVICE_FRAME])(
  "rejects a %s that no longer has the text it searches, because it would find nothing",
  (file) => {
    write(file, "<PopoverContent />");
    expect(() => filesWithToolbar(web)).toThrow(file);
  },
);
