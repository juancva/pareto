// @vitest-environment node
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { REPO_ROOT } from "../../utils/checkout-addresses";

const SCRIPT = "scripts/open-first-deploy-issue.sh";
const CHECKLIST = "docs/operations-sop/first-deploy-checklist.md";
const REPO_URL = "https://github.com/tester/new-app";
const DOCS_URL = `${REPO_URL}/blob/main/docs`;
const FAKE_GH = `#!/bin/bash
case "$1 $2" in
  "repo view") echo "${REPO_URL}" ;;
  "label create") echo "$3" >> "$SANDBOX/labels" ;;
  "issue list") [ ! -f "$SANDBOX/issues" ] || echo "Before the first deploy" ;;
  "issue create") printf '%s\\0' "$@" >> "$SANDBOX/issues" ;;
esac
`;

let sandbox: string;

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "first-deploy-issue-"));
  for (const file of [SCRIPT, CHECKLIST]) cpSync(join(REPO_ROOT, file), join(sandbox, file));
  writeFileSync(join(sandbox, "gh"), FAKE_GH, { mode: 0o755 });
});
afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

const openIssue = () =>
  execFileSync("bash", [join(sandbox, SCRIPT)], {
    env: { ...process.env, SANDBOX: sandbox, PATH: `${sandbox}:${process.env.PATH}` },
    stdio: "pipe",
  });
const openedIssue = () => readFileSync(join(sandbox, "issues"), "utf8").split("\0").slice(0, -1);
const boxesOf = (body = "") => body.split("\n").filter((line) => line.startsWith("- "));

it("has one box for each row of the checklist and each guide", () => {
  writeFileSync(
    join(sandbox, CHECKLIST),
    `# Checklist

| #   | Check               | How    | If you skip it |
| --- | ------------------- | ------ | -------------- |
| 1   | The domain is yours | Buy it | Nobody comes   |
| 12  | \`main\` is closed  | Ask    | It breaks      |

| Event | Alert |
| ----- | ----- |
| Error | Yes   |
`,
  );
  openIssue();
  const issue = openedIssue();
  const body = issue.pop();
  expect(issue).toEqual([
    "issue",
    "create",
    "--repo",
    REPO_URL,
    "--title",
    "Before the first deploy",
    "--body",
  ]);
  expect(boxesOf(body)).toEqual([
    `- [ ] Connect the providers ([how](${DOCS_URL}/fork-guide.md#connect-the-providers))`,
    `- [ ] The domain is yours ([row 1](${DOCS_URL}/operations-sop/first-deploy-checklist.md))`,
    `- [ ] \`main\` is closed ([row 12](${DOCS_URL}/operations-sop/first-deploy-checklist.md))`,
    `- [ ] Go through the release checklist ([how](${DOCS_URL}/operations-sop/release-checklist.md))`,
  ]);
});

it("has the boxes of the real checklist", () => {
  openIssue();
  const body = openedIssue().pop();
  expect(boxesOf(body).length).toBeGreaterThan(10);
  expect(body).toMatch(/firewall[^]*decoy path[^]*AI model/);
});

it("creates the triage labels, and does nothing the second time", () => {
  openIssue();
  const labels = () => readFileSync(join(sandbox, "labels"), "utf8").trim().split("\n");
  const triage = ["needs-triage", "needs-info", "ready-for-agent", "ready-for-human"];
  const opened = openedIssue();
  expect(labels()).toEqual(triage);

  openIssue();
  expect(openedIssue()).toEqual(opened);
  expect(labels()).toEqual(triage);
});
