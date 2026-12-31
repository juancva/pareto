// @vitest-environment node
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { exampleLinesThatDisagree, readCheckout, REPO_ROOT } from "../../utils/checkout-addresses";

const config = readCheckout("supabase/config.toml");

it.each(["apps/web/.env.example", "supabase/functions/.env.example"])(
  "%s uses the ports of supabase/config.toml",
  (file) => {
    const env = readCheckout(file);
    expect(env).toMatch(/^NEXT_PUBLIC_SITE_URL=http:\/\/localhost:\d+$/m);
    expect(exampleLinesThatDisagree(config, env)).toEqual([]);
  },
);

it("names every secret that the Edge Functions read, or a project deploys without it", () => {
  const folder = "supabase/functions";
  const example = readCheckout(`${folder}/.env.example`);
  const setWithoutTheFile = /^(SUPABASE_.*|.*_TEST|MAILPIT_HOST|MAILPIT_PORT)$/;
  const names = readdirSync(join(REPO_ROOT, folder), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\btest\.tsx?$/.test(file))
    .flatMap((file) => [
      ...readCheckout(`${folder}/${file}`).matchAll(/Deno\s*\.env\s*\.get\("(\w+)"/g),
    ])
    .map(([, name = ""]) => name);

  expect(names).toContain("ALLOWED_ORIGINS");
  const shown = new Set([...example.matchAll(/^(?:# )?(\w+)=\S*$/gm)].map(([, name]) => name));
  expect(names.filter((name) => !setWithoutTheFile.test(name) && !shown.has(name))).toEqual([]);
});

it("gives no secret the prefix that publishes it in the browser", () => {
  const search = (names: string) => {
    const { status, stdout, stderr } = spawnSync(
      "git",
      ["grep", "--untracked", "-nE", `NEXT_PUBLIC_[A-Z0-9_]*(${names})`],
      { cwd: REPO_ROOT, encoding: "utf8" },
    );
    expect([0, 1], stderr).toContain(status);
    return stdout;
  };

  expect(search("PUBLISHABLE")).toContain("apps/web/lib/env.ts");
  expect(
    search("SECRET|SERVICE_ROLE|PRIVATE|PASSWORD"),
    "NEXT_PUBLIC_ puts the value in the JavaScript of every visitor: remove the prefix, read it on the server, and rotate it if it was deployed.",
  ).toBe("");
});
