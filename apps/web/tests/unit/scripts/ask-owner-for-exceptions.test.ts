// @vitest-environment node

import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../../../../..");
const HOOK = join(ROOT, ".claude/hooks/ask-owner-for-exceptions.mjs");
const EXCEPTIONS = "packages/hooks/exceptions.ts";
const CALLERS = "packages/hooks/authorization-callers.ts";

async function answerTo(tool: string, input: Record<string, string>, mode = "default") {
  const running = promisify(execFile)("node", [HOOK]);
  running.child.stdin?.end(
    JSON.stringify({ tool_name: tool, tool_input: input, permission_mode: mode }),
  );
  const { stdout: output } = await running;
  if (!output) return { decision: "free", reason: "" };
  const { hookSpecificOutput } = JSON.parse(output) as {
    hookSpecificOutput: { permissionDecision: string; permissionDecisionReason: string };
  };
  return {
    decision: hookSpecificOutput.permissionDecision,
    reason: hookSpecificOutput.permissionDecisionReason,
  };
}

describe.concurrent("the owner answers for the lists that take a read out of coverage", () => {
  it.each([
    ["Edit", { file_path: join(ROOT, EXCEPTIONS) }],
    ["Write", { file_path: join(ROOT, CALLERS) }],
    ["Edit", { file_path: `/another/worktree/${EXCEPTIONS}` }],
  ])("asks the owner before %s %o", async (tool, input) => {
    const { decision, reason } = await answerTo(tool, input);
    expect(decision).toBe("ask");
    expect(reason).toContain("stop and report the entry you need and why");
  });

  it.each([
    `echo 'x' >> ${EXCEPTIONS}`,
    `cat > "${CALLERS}" <<'EOF'\nexport {};\nEOF`,
    `echo x | tee -a ${EXCEPTIONS}`,
    `sed -i '' 's/a/b/' ${EXCEPTIONS}`,
    `perl -pi -e 's/a/b/' ${CALLERS}`,
    `cp /tmp/new.ts ${EXCEPTIONS}`,
    `mv ${EXCEPTIONS} /tmp/old.ts`,
    "rm -rf packages/hooks",
    "cd packages/hooks && sed -i '' 's/a/b/' exceptions.ts",
    "sed -i '' 's/a/b/' packages/hooks/*.ts",
    "sed -i '' 's/a/b/' packages/hooks/**/*.ts",
    "rm packages/hooks/{index,exceptions}.ts",
    `F=${EXCEPTIONS}; sed -i '' 's/a/b/' "$F"`,
    `git checkout main -- ${EXCEPTIONS}`,
    `git restore ${CALLERS}`,
    `python3 - <<'E'\np='${EXCEPTIONS}'\nopen(p,'w').write('x')\nE`,
    `python3 -c "import pathlib; pathlib.Path('${CALLERS}').write_text('')"`,
    `node -e "require('fs').writeFileSync('${EXCEPTIONS}', '')"`,
  ])("refuses the shell command %s, and points to the Edit tool", async (command) => {
    const { decision, reason } = await answerTo("Bash", { command });
    expect(decision).toBe("deny");
    expect(reason).toContain("Use the Edit tool");
  });

  it.each([
    `cat ${EXCEPTIONS}`,
    `sed -n 1,40p ${EXCEPTIONS}`,
    "grep -rn get_my_profile packages/hooks 2>/dev/null > /tmp/found.txt",
    `git diff main -- ${CALLERS} | head -20`,
    `git add ${EXCEPTIONS} ${CALLERS}`,
    `git show main:${EXCEPTIONS}`,
    `cp ${EXCEPTIONS} /tmp/copy.ts`,
    `cat ${EXCEPTIONS}; rm /tmp/copy.ts`,
    `node -e "console.log(require('fs').readFileSync('${EXCEPTIONS}', 'utf8'))"`,
    "echo x > packages/hooks/exceptions-notes.txt",
    "sed -i '' 's/a/b/' packages/hooks/lib/queries/*.ts",
    "rm packages/hooks/tests/*.snap",
    "rm packages/hooks/{lib,tests}/old.ts",
    "git checkout main",
    "pnpm test",
  ])("leaves the shell command %s free", async (command) => {
    expect((await answerTo("Bash", { command })).decision).toBe("free");
  });

  it.each([
    ["Edit", { file_path: join(ROOT, "packages/hooks/read-map.generated.ts") }],
    ["Write", { file_path: join(ROOT, "apps/web/lib/exceptions.ts") }],
  ])("leaves %s on another file free: %o", async (tool, input) => {
    expect((await answerTo(tool, input)).decision).toBe("free");
  });

  it.each([
    ["Edit", { file_path: join(ROOT, CALLERS) }],
    ["Bash", { command: `sed -i '' 's/a/b/' ${EXCEPTIONS}` }],
  ])("stops %s %o only while permission prompts are on", async (tool, input) => {
    expect((await answerTo(tool, input, "acceptEdits")).decision).not.toBe("free");
    expect((await answerTo(tool, input, "bypassPermissions")).decision).toBe("free");
  });

  it("runs before every tool that can write, with no rule that asks in every mode", () => {
    const { permissions, hooks } = JSON.parse(
      readFileSync(join(ROOT, ".claude/settings.json"), "utf8"),
    ) as {
      permissions?: { ask?: string[] };
      hooks: { PreToolUse: { matcher: string; hooks: unknown[] }[] };
    };
    expect(hooks.PreToolUse).toEqual([
      {
        matcher: "Edit|Write|NotebookEdit|Bash|PowerShell|Monitor",
        hooks: [
          {
            type: "command",
            command: 'node "$CLAUDE_PROJECT_DIR"/.claude/hooks/ask-owner-for-exceptions.mjs',
            timeout: 10,
          },
        ],
      },
    ]);
    expect(permissions?.ask).toBeUndefined();
    for (const file of [EXCEPTIONS, CALLERS]) expect(existsSync(join(ROOT, file))).toBe(true);
  });
});
