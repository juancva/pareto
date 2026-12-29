// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { REPO_ROOT } from "../../utils/checkout-addresses";

vi.setConfig({ testTimeout: 30_000 });

const BASE = "a".repeat(40);
const CI = { GITHUB_ACTIONS: "true" };

let sandbox: string;
let clone: string;
let worktree: string;

const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.test", ...args], {
    cwd: clone,
    stdio: "pipe",
  });

beforeEach(() => {
  sandbox = realpathSync(mkdtempSync(join(tmpdir(), "security-scans-")));
  clone = join(sandbox, "clone");
  worktree = join(sandbox, "worktree");
  mkdirSync(join(sandbox, "bin"));
  writeFileSync(
    join(sandbox, "bin/docker"),
    `#!/bin/sh\nprintf '%s\\n' "$@" >> "${sandbox}/calls"\nprintf '%s' "$ANSWER"\n`,
    { mode: 0o755 },
  );
  cpSync(join(REPO_ROOT, "scripts/security-scans.sh"), join(clone, "scripts/security-scans.sh"));
  git("init", "-q");
  git("add", ".");
  git("commit", "-q", "-m", "scans");
  git("worktree", "add", "-q", "--detach", worktree);
});
afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

function scan(scanners: string[], env: Record<string, string> = {}, checkout = clone) {
  const { GITHUB_ACTIONS: _ci, SCAN_BASE: _base, ...parentEnv } = process.env;
  const { status, stdout } = spawnSync(
    "bash",
    [join(checkout, "scripts/security-scans.sh"), ...scanners],
    {
      env: { ...parentEnv, ...env, PATH: `${join(sandbox, "bin")}:${process.env.PATH}` },
      encoding: "utf8",
    },
  );
  const calls = join(sandbox, "calls");
  return {
    status,
    stdout,
    docker: existsSync(calls) ? readFileSync(calls, "utf8").trim().split("\n") : [],
  };
}

it.each([
  ["the staged files on a laptop", {}, "--staged"],
  ["the whole history when CI runs by hand", CI, "--log-opts=HEAD"],
  ["the whole history on a first push", { ...CI, SCAN_BASE: "0".repeat(40) }, "--log-opts=HEAD"],
  ["the new commits in CI", { ...CI, SCAN_BASE: BASE }, `--log-opts=${BASE}..HEAD`],
])("Gitleaks reads %s", (_what, env, range) => {
  const { status, docker } = scan(["gitleaks"], env);
  expect(status).toBe(0);
  expect(docker.slice(-4)).toEqual(["git", "--redact", range, "."]);
});

it("Gitleaks can read the history from a linked worktree", () => {
  const { docker } = scan(["gitleaks"], {}, worktree);
  expect(docker).toContain(`${worktree}:/src:ro`);
  expect(docker).toContain(`${clone}/.git:${clone}/.git:ro`);
});

it.each([
  ["a base that is not a commit", ["gitleaks"], { ...CI, SCAN_BASE: "main; id" }],
  ["an unknown scanner", ["trivy"], {}],
  ["no scanner", [], {}],
])("refuses %s, and runs nothing", (_what, scanners, env) => {
  expect(scan(scanners, env)).toMatchObject({ status: 2, docker: [] });
});

const FINDING = { path: "a.ts", start: { line: 3 }, check_id: "eval" };

it.each([
  ["it read files", { scanned: ["a.ts"], errors: [], results: [] }, true],
  ["it read no file", { scanned: [], errors: [], results: [] }, false],
  ["it could not read one", { scanned: ["a.ts"], errors: [{}], results: [] }, false],
])("Semgrep passes only without errors and with files: %s", (_what, answer, passes) => {
  const { scanned, ...rest } = answer;
  const ANSWER = JSON.stringify({ paths: { scanned }, ...rest });
  expect(scan(["semgrep"], { ANSWER }).status === 0).toBe(passes);
});

it("runs the next scanner after one fails, and then fails", () => {
  const { status, docker } = scan(["semgrep", "gitleaks"], { ANSWER: "not json" });
  expect(docker).toEqual(expect.arrayContaining(["semgrep", "--redact"]));
  expect(status).toBe(1);
});

it("Semgrep shows where each finding is", () => {
  const ANSWER = JSON.stringify({ paths: { scanned: ["a.ts"] }, errors: [], results: [FINDING] });
  expect(scan(["semgrep"], { ANSWER }).stdout).toContain("a.ts\t3\teval");
});
