// @vitest-environment node

import { execFile } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { REPO_ROOT } from "../../utils/checkout-addresses";
import { writeFile } from "../../utils/script-sandbox";

const HOOK = ".claude/hooks/ask-owner-for-hosted-supabase.mjs";
const RULE = ".claude/rules/supabase-project.md";
const STAGING = "p".repeat(20);
const PRODUCTION = "q".repeat(20);
const PINNED = "pnpm -w run supabase";

let sandbox: string;

beforeAll(() => {
  sandbox = mkdtempSync(join(tmpdir(), "hosted-supabase-"));
  cpSync(join(REPO_ROOT, HOOK), join(sandbox, HOOK));
  const table = `| Staging | \`${STAGING}\` |\n| Production  | \`${PRODUCTION}\` |\n`;
  writeFile(join(sandbox, RULE), table);
});
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

async function answerTo(tool: string, input: Record<string, string>) {
  const running = promisify(execFile)("node", [join(sandbox, HOOK)]);
  running.child.stdin?.end(
    JSON.stringify({ tool_name: tool, tool_input: input, permission_mode: "bypassPermissions" }),
  );
  const { stdout } = await running;
  if (!stdout) return "free";
  const { hookSpecificOutput: answer } = JSON.parse(stdout) as {
    hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string };
  };
  return `${answer.permissionDecision}: ${answer.permissionDecisionReason}`;
}
const run = (command: string) => answerTo("Bash", { command });

describe.concurrent("the owner answers for each write to a hosted Supabase project", () => {
  it.each([
    [`${PINNED} db push --remote=${PRODUCTION}`, `Production (${PRODUCTION})`],
    [`cd supabase && ${PINNED} functions deploy --remote=${STAGING}`, `Staging (${STAGING})`],
    [`FOO=1 ${PINNED} secrets set A=b --remote=${PRODUCTION}`, "secrets set writes to Production"],
    [`bash scripts/supabase.sh db reset --remote=${STAGING}`, "db reset writes to Staging"],
    [`pnpm supabase:reset --remote=${STAGING}`, "db reset writes to Staging"],
    [`bash -c "${PINNED} db push --remote=${PRODUCTION}"`, "Production"],
    [`${PINNED} db query --remote=${PRODUCTION} "delete from x"`, "Production"],
    [`${PINNED} db push --remote=other`, "other, which is not in .claude/rules"],
    [`${PINNED} projects delete ${PRODUCTION}`, "projects delete writes to Production"],
    [`${PINNED} db pull --remote=${PRODUCTION}`, "db pull writes to Production"],
    [`pnpm -C /repo -w run supabase db push --remote=${STAGING}`, "Staging"],
    [`npm --prefix . run supabase -- db push --remote=${STAGING}`, "Staging"],
    [`./scripts/supabase.sh db push --remote=${STAGING}`, "Staging"],
    [`bash -x scripts/supabase.sh db push --remote=${STAGING}`, "Staging"],
    [`timeout 600 ${PINNED} db push --remote=${STAGING}`, "Staging"],
    [`sudo -E ${PINNED} db push --remote=${STAGING}`, "Staging"],
    [`X="$(${PINNED} db push --remote=${STAGING})"`, "Staging"],
    [`bash <<'E'\n${PINNED} db push --remote=${STAGING}\nE`, "Staging"],
    [`pnpm -w run \\\n supabase db push --remote=${STAGING}`, "Staging"],
    [`${PINNED} db push --remote=${STAGING} # --dry-run`, "Staging"],
    [`${PINNED} db push --db-url postgresql://u@db.example.test/x`, "a database URL"],
  ])("asks before %s", async (command, project) => {
    const answer = await run(command);
    expect(answer).toMatch(/^ask: /);
    expect(answer).toContain(project);
  });

  it.each([
    "supabase db push",
    "npx --yes supabase@2 db reset",
    "pnpm exec supabase db push",
    "pnpm dlx supabase secrets list",
    "cd supabase && supabase status",
    "echo $(supabase projects list)",
    'OUT="$(supabase db push)"',
    "npx -p supabase@2 supabase db push",
    `pnpm supabase db push --remote=${STAGING}`,
  ])("refuses a CLI that may not be the pinned one: %s", async (command) => {
    expect(await run(command)).toMatch(/^deny: .*pnpm -w run supabase/);
  });

  it("refuses two hosted writes in one command", async () => {
    const push = `${PINNED} db push --remote=${STAGING}`;
    const deploy = `${PINNED} functions deploy --remote=${STAGING}`;
    expect(await run(`${push} && ${deploy}`)).toMatch(/^deny: Run one hosted write at a time/);
  });

  it.each([
    `${PINNED} db push`,
    `${PINNED} migration list --remote=${PRODUCTION}`,
    `${PINNED} db push --dry-run --remote=${PRODUCTION}`,
    `${PINNED} config diff --remote=${PRODUCTION}`,
    `${PINNED} db push --db-url postgresql://u@127.0.0.1:54322/x`,
    "pnpm supabase stop --no-backup --project-id pareto-2",
    "pnpm supabase:gen:types",
    "pnpm --filter @repo/web test supabase",
    "grep -rn 'supabase db push' docs",
    "git commit -m 'docs: one\n\nsupabase db push is safe'",
    "cat > /tmp/x.md <<'E'\nsupabase db push\nE",
    "cat <<\\END-X\nsupabase db push\nEND-X",
    "echo hi # see; supabase db push",
    "timeout 60 pnpm test",
    "which supabase",
  ])("leaves %s free", async (command) => {
    expect(await run(command)).toBe("free");
  });

  it.each([
    ["mcp__supabase__execute_sql", { project_id: PRODUCTION, query: "delete from x" }],
    ["mcp__claude_ai_Supabase__apply_migration", { project_id: PRODUCTION, query: "select 1" }],
  ])("asks before %s, and points to the deploy that leaves history", async (tool, input) => {
    expect(await answerTo(tool, input)).toMatch(
      /^ask: .* writes to Production .*db push --remote=<ref>/,
    );
  });

  it.each([
    ["mcp__supabase__execute_sql", { query: "select 1 -- delete\n where a = 'update'" }],
    ["mcp__supabase__list_tables", { project_id: PRODUCTION }],
  ])("leaves the read %s free", async (tool, input) => {
    expect(await answerTo(tool, input as Record<string, string>)).toBe("free");
  });

  it("runs before every tool that can reach a hosted project, and reads the rows of the rule", () => {
    const { hooks } = JSON.parse(
      readFileSync(join(REPO_ROOT, ".claude/settings.json"), "utf8"),
    ) as { hooks: { PreToolUse: { matcher: string; hooks: { command: string }[] }[] } };
    const entry = hooks.PreToolUse.find(({ hooks: [hook] }) => hook?.command.includes(HOOK));
    const matcher = new RegExp(`^(?:${entry?.matcher})$`);
    for (const server of ["supabase", "claude_ai_Supabase", "plugin_supabase_supabase"]) {
      expect(`mcp__${server}__execute_sql`).toMatch(matcher);
    }
    expect("Bash").toMatch(matcher);
    expect(readFileSync(join(REPO_ROOT, RULE), "utf8")).toMatch(
      /^\| Dev +\| `[^`]+` +\|\n\| Staging +\| `[^`]+` +\|\n\| Production +\| `[^`]+` +\|$/m,
    );
  });
});
