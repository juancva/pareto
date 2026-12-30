// @vitest-environment node
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  configWith,
  readCheckout,
  REMOTES,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";

let sandbox: string;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "local-ports-"));
  mkdirSync(join(sandbox, "scripts"));
  mkdirSync(join(sandbox, "supabase"));
  copyFileSync(join(REPO_ROOT, "scripts/local-ports.sh"), join(sandbox, "scripts/local-ports.sh"));
});

afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

it.each([
  ["APP_PORT", 'site_url = "http://127.0.0.1:3000"', 'site_url = "http://127.0.0.1"'],
  ["SUPABASE_URL", "[api]\nenabled = true\nport = 54321", "[api]\nenabled = true"],
  ["MAILPIT_URL", "[local_smtp]\nenabled = true\nport = 54324", "[local_smtp]\nenabled = true"],
  ["MAILPIT_HOST", 'project_id = "pareto"\n', ""],
])("fails and names %s when the config does not give it", (name, before, after) => {
  const config = configWith(readCheckout("supabase/config.toml"), TEMPLATE_PORTS) + REMOTES;
  expect(config).toContain(before);
  writeFileSync(join(sandbox, "supabase/config.toml"), config.replace(before, after));
  expect(() =>
    execFileSync("bash", [join(sandbox, "scripts/local-ports.sh")], { stdio: "pipe" }),
  ).toThrow(name);
});

it("accepts only the project ids that Supabase keeps as they are", () => {
  const kept = ["a".repeat(38), "Shop_2.0-x", "9lives"];
  const renamed = ["a".repeat(39), "", "my app", "_shop", "../shop", "my/shop", "caf\u00e9"];
  const accepted = execFileSync(
    "bash",
    [
      "-c",
      `source "$1"; shift; for id in "$@"; do assert_project_id_is_kept_by_supabase name "$id" 2>/dev/null && echo "$id"; done; true`,
      "bash",
      join(REPO_ROOT, "scripts/local-ports.sh"),
      ...renamed,
      ...kept,
    ],
    { encoding: "utf8" },
  );
  expect(accepted.trim().split("\n")).toEqual(kept);
});
