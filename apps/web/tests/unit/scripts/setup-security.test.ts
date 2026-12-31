// @vitest-environment node
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { REPO_ROOT } from "../../utils/checkout-addresses";
import { fakeCommand, git, pathWith } from "../../utils/script-sandbox";

vi.setConfig({ testTimeout: 30_000 });

const SCRIPT = "scripts/setup-security.sh";
const ANSWER_IN_A_TERMINAL = `
import os, pty, re, sys
yes_to, *command = sys.argv[1:]
pid, terminal = pty.fork()
if pid == 0: os.execvp(command[0], command)
question = ""
while True:
    try: shown = os.read(terminal, 1024).decode(errors="replace")
    except OSError: break
    if not shown: break
    sys.stdout.write(shown)
    question += shown
    if question.endswith("[y/N] "):
        os.write(terminal, b"y\\n" if re.search(yes_to, question.splitlines()[-1]) else b"n\\n")
        question = ""
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]))
`;
const FAKE_GH = `api=repos/tester/new-app
case "$*" in
  "repo view"*) echo tester/new-app ;;
  "api $api") cat "$SANDBOX/info" ;;
  "api $api/vulnerability-alerts --silent") exit 1 ;;
  "api $api/code-scanning/default-setup --jq .state") echo "$CODEQL" ;;
  "api $api/rules/branches/main --paginate --slurp") cat "$SANDBOX/rules" ;;
  "api repos/tester/new-app/rulesets?includes_parents=false"*) ;;
  "variable list"*) cat "$SANDBOX/scans" ;;
  "variable get"*) cat "$SANDBOX/scans" ;;
  "variable set"*) echo "$*" >> "$SANDBOX/writes"; echo "\${!#}" > "$SANDBOX/scans" ;;
  *) echo "$*" >> "$SANDBOX/writes" ;;
esac
`;

const FREE_PRIVATE = { visibility: "private" };
const PRIVATE_WITH_CODEQL = {
  visibility: "private",
  security_and_analysis: { code_security: { status: "enabled" } },
};
const PUBLIC = {
  visibility: "public",
  security_and_analysis: { secret_scanning_push_protection: { status: "enabled" } },
};

let sandbox: string;

beforeAll(() => {
  sandbox = mkdtempSync(join(tmpdir(), "setup-security-"));
  cpSync(join(REPO_ROOT, SCRIPT), join(sandbox, SCRIPT));
  cpSync(join(REPO_ROOT, "scripts/protect-main.sh"), join(sandbox, "scripts/protect-main.sh"));
  fakeCommand(join(sandbox, "bin"), "gh", FAKE_GH);
  git(sandbox, "init", "-q", "--template=");
});
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));
beforeEach(() => rmSync(join(sandbox, "writes"), { force: true }));

const NOTHING = "matches no question^";
const EVERYTHING = "";

interface Setup {
  scans?: string;
  repo?: object;
  codeql?: string;
  rules?: object[];
  yesTo?: string;
  terminal?: boolean;
}

function setup(given: Setup) {
  const {
    scans = "",
    repo = FREE_PRIVATE,
    codeql = "",
    rules = [],
    yesTo = NOTHING,
    terminal = true,
  } = given;
  const info = {
    full_name: "tester/new-app",
    default_branch: "main",
    permissions: { admin: true },
    owner: { type: "User" },
    ...repo,
  };
  writeFileSync(join(sandbox, "info"), JSON.stringify(info));
  writeFileSync(join(sandbox, "scans"), scans);
  writeFileSync(join(sandbox, "rules"), JSON.stringify([rules]));
  const script = ["bash", join(sandbox, SCRIPT)];
  const [command = "", ...args] = terminal
    ? ["python3", "-c", ANSWER_IN_A_TERMINAL, yesTo, ...script]
    : script;
  const { status, stdout, stderr } = spawnSync(command, args, {
    env: {
      ...process.env,
      SANDBOX: sandbox,
      CODEQL: codeql,
      PATH: pathWith(join(sandbox, "bin")),
    },
    input: "",
    encoding: "utf8",
  });
  const writes = join(sandbox, "writes");
  return {
    status,
    output: stdout + stderr,
    writes: existsSync(writes) ? readFileSync(writes, "utf8").trim().split("\n") : [],
    scans: readFileSync(join(sandbox, "scans"), "utf8").trim(),
  };
}

it("writes nothing without a terminal, even when every answer would be yes", () => {
  const { status, output, writes } = setup({ terminal: false, yesTo: EVERYTHING });
  expect({ status, writes }).toEqual({ status: 0, writes: [] });
  expect(output).toContain("Pending owner approval");
});

it("writes nothing when the owner says no to everything", () => {
  const { status, writes } = setup({
    scans: "semgrep gitleaks",
    repo: PUBLIC,
    codeql: "configured",
  });
  expect({ status, writes }).toEqual({ status: 0, writes: [] });
});

it("adds the scanners that the owner chooses, and nothing before the last yes", () => {
  expect(setup({ yesTo: "Use Semgrep" }).writes).toEqual([]);
  expect(setup({ yesTo: "Semgrep|Set Web CI" }).scans).toBe("semgrep");
  expect(setup({ scans: "semgrep", yesTo: "Use Gitleaks|Set Web CI" }).scans).toBe(
    "semgrep gitleaks",
  );
});

it("keeps Semgrep while CodeQL is not running, also right after asking for it", () => {
  const given = {
    scans: "semgrep gitleaks",
    repo: PRIVATE_WITH_CODEQL,
    codeql: "not-configured",
  };
  expect(setup({ ...given, yesTo: "CodeQL|Remove semgrep|Set Web CI" })).toMatchObject({
    status: 0,
    writes: [
      "api -X PATCH repos/tester/new-app/code-scanning/default-setup -f state=configured --silent",
    ],
    scans: "semgrep gitleaks",
  });
});

it("removes only the scanner that the owner names", () => {
  const given = { scans: "semgrep gitleaks", repo: PUBLIC, codeql: "configured" };
  expect(setup({ ...given, yesTo: "Remove semgrep|Set Web CI" }).scans).toBe("gitleaks");
});

it("can remove the last scanner", () => {
  const given = { scans: "semgrep", repo: PUBLIC, codeql: "configured" };
  expect(setup({ ...given, yesTo: "Remove semgrep|Set Web CI" })).toMatchObject({
    status: 0,
    writes: ["variable delete SECURITY_SCANS --repo tester/new-app"],
  });
});

it("stops when it does not know a scanner that is already set", () => {
  const { status, output, writes } = setup({ scans: "trivy", yesTo: "Set Web CI" });
  expect({ status, writes }).toEqual({ status: 1, writes: [] });
  expect(output).toContain("Review existing SECURITY_SCANS");
});

it("offers its own scanner when the owner declines the one of GitHub", () => {
  const repo = {
    visibility: "private",
    security_and_analysis: {
      code_security: { status: "enabled" },
      secret_scanning: { status: "enabled" },
    },
  };
  const yesTo = "Use Semgrep|Use Gitleaks|Set Web CI";
  expect(setup({ repo, codeql: "not-configured", yesTo }).scans).toBe("semgrep gitleaks");
});

const REQUIRED = [
  "Lint, Typecheck, Test, Build",
  "Integration tests (local Supabase)",
  "E2E tests (agent-browser)",
];
const pullRequest = (required_review_thread_resolution: boolean) => ({
  type: "pull_request",
  parameters: { required_review_thread_resolution },
});
const PULL_REQUEST = pullRequest(true);
const checks = (...contexts: string[]) => ({
  type: "required_status_checks",
  parameters: { required_status_checks: contexts.map((context) => ({ context })) },
});
const PROTECT = "Require a squash PR";

it.each([
  ["only a pull request", [PULL_REQUEST], REQUIRED],
  ["another check", [PULL_REQUEST, checks("Vercel")], REQUIRED],
  ["one of the three", [PULL_REQUEST, checks(...REQUIRED.slice(0, 1))], REQUIRED.slice(1)],
  ["the checks without a pull request", [checks(...REQUIRED)], ["a pull request"]],
  [
    "everything except resolved threads",
    [pullRequest(false), checks(...REQUIRED)],
    ["resolved review threads"],
  ],
])("names what is missing when main requires %s, and protects it", (_what, rules, missing) => {
  const { output, writes } = setup({ rules, yesTo: PROTECT });
  for (const name of missing) expect(output).toContain(`main does not require: ${name}`);
  expect(writes.join()).toContain("rulesets");
});

it("leaves main alone when it already requires everything", () => {
  const { output, writes } = setup({
    rules: [PULL_REQUEST, checks(...REQUIRED)],
    yesTo: PROTECT,
  });
  expect(output).toContain("main already requires");
  expect(writes).toEqual([]);
});
