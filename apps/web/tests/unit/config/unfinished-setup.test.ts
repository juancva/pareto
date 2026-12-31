// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { findUnfinishedSetup } from "@/lib/unfinished-setup";
import { writeFile } from "../../utils/script-sandbox";

const FINISHED = {
  brand: { appName: "Shop", supportEmail: "help@shop.com", emailLogoPath: "/shop.png" },
  turnstileSiteKey: "0x4AAA",
};

let project: string;

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), "unfinished-setup-"));
  writeFile(join(project, "package.json"), '{"name":"shop"}');
  writeFile(
    join(project, "supabase/config.toml"),
    '[remotes.production]\nproject_id = "prodref"\n',
  );
  writeFile(join(project, "apps/web/app/favicon.ico"), "their own");
  writeFile(join(project, "apps/web/public/shop.png"), "their own");
});
afterEach(() => rmSync(project, { recursive: true, force: true }));

it("lets a finished project go, also without a file that it replaced with another", () => {
  expect(findUnfinishedSetup(project, FINISHED)).toEqual([]);
});

it.each([
  ["app name", { appName: "Pareto" }],
  ["support email", { supportEmail: "Support@Example.test" }],
])("names the %s when it is the only one left", (what, left) => {
  const setup = { ...FINISHED, brand: { ...FINISHED.brand, ...left } };
  expect(findUnfinishedSetup(project, setup)).toEqual([expect.stringContaining(what)]);
});

it("names the captcha when it is the only one left", () => {
  expect(findUnfinishedSetup(project, { ...FINISHED, turnstileSiteKey: null })).toEqual([
    expect.stringContaining("NEXT_PUBLIC_TURNSTILE_SITE_KEY"),
  ]);
});

it("names the production block when its ref is still the placeholder", () => {
  writeFile(
    join(project, "supabase/config.toml"),
    '[remotes.production]\nproject_id = "<FILL_IN_PROD_REF>"\n',
  );
  expect(findUnfinishedSetup(project, FINISHED)).toEqual([
    expect.stringContaining("[remotes.production]"),
  ]);
});
