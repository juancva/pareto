// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configWith,
  readCheckout,
  REPO_ROOT,
  TEMPLATE_PORTS,
} from "../../utils/checkout-addresses";

vi.setConfig({ testTimeout: 30_000 });

const CONFIG = "supabase/config.toml";
const FUNCTIONS_ENV = "supabase/functions/.env";
const CAPTURE_OFF = "LOCAL_EMAIL_CAPTURE=false\n";

let sandbox: string;
let clone: string;
let worktree: string;
let calls: string;

const write = (path: string, content: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
const run = (checkout: string, script: string, ...args: string[]) =>
  execFileSync("bash", [join(checkout, "scripts", script), ...args], {
    cwd: script === "email-mode.sh" ? sandbox : checkout,
    env: { ...process.env, PATH: `${join(sandbox, "bin")}:${process.env.PATH}` },
    stdio: "pipe",
  });
const giveSlot = (checkout: string) => {
  const config = readFileSync(join(checkout, CONFIG), "utf8");
  write(join(checkout, CONFIG), `# WORKTREE_SLOT=2 (managed)\n${config}`);
  git(checkout, "update-index", "--skip-worktree", CONFIG);
};

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "own-database-"));
  clone = join(sandbox, "clone");
  worktree = join(sandbox, "worktree");
  calls = join(sandbox, "calls");
  for (const command of ["supabase", "docker", "pnpm"]) {
    write(join(sandbox, "bin", command), `#!/bin/sh\necho "${command} $*" >> "${calls}"\nexit 1\n`);
    execFileSync("chmod", ["+x", join(sandbox, "bin", command)]);
  }
  write(join(clone, CONFIG), configWith(readCheckout(CONFIG), TEMPLATE_PORTS));
  write(join(clone, ".gitignore"), `${FUNCTIONS_ENV}\n`);
  write(join(clone, "supabase/migrations/1_squashed_baseline.sql"), "select 1;\n");
  for (const script of ["squash-to-main.sh", "email-mode.sh", "local-ports.sh"]) {
    cpSync(join(REPO_ROOT, "scripts", script), join(clone, "scripts", script));
  }
  git(clone, "init", "-q", "-b", "main");
  git(clone, "add", ".");
  git(clone, "commit", "-q", "-m", "template");
  git(clone, "worktree", "add", "-q", "-b", "dev", worktree);
  for (const checkout of [clone, worktree]) write(join(checkout, FUNCTIONS_ENV), CAPTURE_OFF);
});
afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

describe.each([
  ["squash-to-main.sh", [], "supabase db reset"],
  ["email-mode.sh", ["mailpit"], "pnpm supabase:stop"],
])("%s", (script, args, firstCall) => {
  it("refuses a worktree without a slot before it writes or calls anything", () => {
    expect(() => run(worktree, script, ...args)).toThrow(/database of the main checkout/);
    expect(existsSync(calls)).toBe(false);
    expect(git(worktree, "status", "--porcelain")).toBe("");
    expect(readFileSync(join(worktree, FUNCTIONS_ENV), "utf8")).toBe(CAPTURE_OFF);
  });

  it("goes on in a worktree with a slot", () => {
    giveSlot(worktree);
    expect(() => run(worktree, script, ...args)).toThrow();
    expect(readFileSync(calls, "utf8")).toContain(firstCall);
  });

  it("goes on in the main checkout", () => {
    git(worktree, "checkout", "-q", "--detach");
    git(clone, "checkout", "-q", "dev");
    expect(() => run(clone, script, ...args)).toThrow();
    expect(readFileSync(calls, "utf8")).toContain(firstCall);
  });
});
