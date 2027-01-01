// @vitest-environment node
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

import { REPO_ROOT } from "../../utils/checkout-addresses";
import { writeFile } from "../../utils/script-sandbox";

const SCRIPT = "scripts/check-dev-toolbar.mjs";
const PANEL = "apps/web/components/dev-toolbar/dev-toolbar.tsx";
const DEVICE_FRAME = "apps/web/components/dev-toolbar/device-frame.tsx";
const BROWSER_FILE = "apps/web/.next/static/chunks/app.js";
const SERVER_FILE = "apps/web/.next/server/app/page.js";

let checkout: string;
const write = (file: string, text: string) => writeFile(join(checkout, file), text);

function check() {
  const { status, stdout, stderr } = spawnSync("node", [join(checkout, SCRIPT)], {
    encoding: "utf8",
  });
  return { status, output: stdout + stderr };
}

beforeEach(() => {
  checkout = mkdtempSync(join(tmpdir(), "toolbar-build-"));
  for (const file of [SCRIPT, PANEL, DEVICE_FRAME]) {
    cpSync(join(REPO_ROOT, file), join(checkout, file));
  }
  write(BROWSER_FILE, "login()");
  write(SERVER_FILE, "login()");
});
afterEach(() => rmSync(checkout, { recursive: true }));

it("accepts a build without the toolbar", () => {
  expect(check()).toEqual({
    status: 0,
    output: "The production build does not have the dev toolbar.\n",
  });
});

it.each([
  ["the panel", BROWSER_FILE, 'jsx("div",{"aria-label":"Dev toolbar"})'],
  ["the panel", SERVER_FILE, 'jsx("div",{"aria-label":"Dev toolbar"})'],
  ["the device frame", BROWSER_FILE, 'jsx(Dialog,{"aria-label":"Device view"})'],
])("rejects a build with %s in %s", (_part, file, text) => {
  write(file, text);
  const { status, output } = check();
  expect(status).toBe(1);
  expect(output).toContain(file.replace("apps/web/", ""));
});

it.each([".next/static", ".next/server"])("rejects a build without %s", (folder) => {
  rmSync(join(checkout, "apps/web", folder), { recursive: true });
  const { status, output } = check();
  expect(status).toBe(1);
  expect(output).toContain(folder);
});

it.each([PANEL, DEVICE_FRAME])(
  "rejects a %s that no longer has the text it searches, because it would find nothing",
  (file) => {
    write(file, "<PopoverContent />");
    const { status, output } = check();
    expect(status).toBe(1);
    expect(output).toContain(file.replace("apps/web/", ""));
  },
);
