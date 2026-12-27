// @vitest-environment node
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CHECKOUT_CONFIGS,
  configWith,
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

describe.each(CHECKOUT_CONFIGS)("local-ports.sh with the config of %s", (_name, checkoutConfig) => {
  it.each([
    ["APP_PORT", 'site_url = "http://127.0.0.1:3000"', 'site_url = "http://127.0.0.1"'],
    ["SUPABASE_URL", "[api]\nenabled = true\nport = 54321", "[api]\nenabled = true"],
    ["MAILPIT_URL", "[local_smtp]\nenabled = true\nport = 54324", "[local_smtp]\nenabled = true"],
    ["MAILPIT_HOST", 'project_id = "pareto"\n', ""],
  ])("fails and names %s when the config does not give it", (name, before, after) => {
    const config = configWith(checkoutConfig, TEMPLATE_PORTS);
    expect(config).toContain(before);
    writeFileSync(join(sandbox, "supabase/config.toml"), config.replace(before, after));
    expect(() =>
      execFileSync("bash", [join(sandbox, "scripts/local-ports.sh")], { stdio: "pipe" }),
    ).toThrow(name);
  });
});
