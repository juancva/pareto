import { readFileSync } from "node:fs";

const RIGHT_FORM = "pnpm -w run supabase <command> --remote=<ref>";
const PROJECTS = new URL("../rules/supabase-project.md", import.meta.url);

const TOKEN =
  /(?<![^\s;|&()])#[^\n]*|(?:"(?:\\[^]|[^"\\])*"|'[^']*'|\\[^]|[^\s;|&()`"'\\])+|[;|&()`\n]+/g;
const SEPARATOR = /^[;|&()`\n]+$/;
const HEREDOC_START = /<<-?\s*\\?(["']?)([\w.-]+)\1/;
const SHELL_READS_IT = /(?:^|[;|&(\s])(?:bash|sh|zsh)\b[^;|&]*$/;
const KEYWORD = /^(?:\w+=.*|then|do|else|if|while|!|\{)$/;
const RUNS_ANOTHER_PROGRAM = /^(?:sudo|env|command|exec|time|timeout|nohup|nice|xargs|caffeinate)$/;
const SHELL = /^(?:.*\/)?(?:bash|sh|zsh|eval)$/;
const PACKAGE_MANAGER = /^(?:pnpm|yarn|npm|bun)$/;
const PACKAGE_RUNNER = /^(?:npx|bunx|pnpx)$/;
const TAKES_A_VALUE = /^(?:-C|--dir|-F|--filter|--prefix|-p|--package|--workdir|--profile)$/;
const CLI = /^(?:.*\/)?supabase(?:@.+)?$/;
const WRAPPER_SCRIPT = /(?:^|\/)scripts\/supabase\.sh$/;
const PROGRAMS = [SHELL, PACKAGE_MANAGER, PACKAGE_RUNNER, CLI, WRAPPER_SCRIPT];

const READS =
  /^(?:list|ls|diff|status|dump|lint|advisors|download|get|show|info|types|view|api-keys)$/;
const SQL_WRITES =
  /\b(?:insert|update|delete|drop|alter|create|truncate|grant|revoke|merge|call|do|copy|comment|refresh|reindex|vacuum|cluster|security)\b/i;
const SQL_TEXT = /--[^\n]*|\/\*[^]*?\*\/|'(?:[^']|'')*'/g;
const MCP_WRITES =
  /^(?:apply|deploy|create|delete|merge|reset|rebase|pause|restore|update)_|^execute_sql$/;

const unquote = (word) => word.replaceAll(/["']/g, "");
const isFlag = (word) => word.startsWith("-");

function withoutHeredocText(command) {
  const kept = [];
  let waiting = null;
  for (const line of command.replaceAll("\\\n", " ").split("\n")) {
    if (waiting) {
      if (line.trim() === waiting.end) waiting = null;
      else if (waiting.isRun) kept.push(line);
      continue;
    }
    kept.push(line);
    const start = HEREDOC_START.exec(line);
    if (start) {
      waiting = { end: start[2], isRun: SHELL_READS_IT.test(line.slice(0, start.index)) };
    }
  }
  return kept.join("\n");
}

function stepsOf(command) {
  const steps = [[]];
  for (const token of withoutHeredocText(command).match(TOKEN) ?? []) {
    if (SEPARATOR.test(token)) steps.push([]);
    else if (!token.startsWith("#")) steps.at(-1).push(token);
  }
  return steps;
}

function positionsOfNames(words) {
  return [...words.keys()].filter(
    (at) => !isFlag(words[at]) && !TAKES_A_VALUE.test(words[at - 1] ?? ""),
  );
}

function remoteOf(args) {
  const at = args.findIndex((word) => /^--(?:remote|db-url)(?:=|$)/.test(word));
  if (at < 0) return null;
  const [flag, ...value] = args[at].split("=");
  const target = value.length > 0 ? value.join("=") : (args[at + 1] ?? "");
  if (/@(?:localhost|127\.0\.0\.1)[:/]/.test(target)) return null;
  return flag === "--remote" ? target : "a database URL";
}

function packageManagerCall(words) {
  const at = positionsOfNames(words).find((index) => !/^(?:run|exec|dlx|x)$/.test(words[index]));
  const [name = "", ...script] = (words[at] ?? "").split(":");
  if (!CLI.test(name)) return null;
  const before = words.slice(0, at);
  const args = [...script, ...words.slice(at + 1)].filter((word) => word !== "--");
  if (script[0] === "reset") args.unshift("db");
  const runsAnotherCli = before.some((word) => /^(?:exec|dlx|x)$/.test(word));
  const canFallToThePath = script.length === 0 && !before.some((word) => /^(?:-w|run)$/.test(word));
  return { args, pinned: !runsAnotherCli && !(canFallToThePath && remoteOf(args) !== null) };
}

function callOf(words) {
  const [program = "", ...rest] = words.map(unquote);
  if (WRAPPER_SCRIPT.test(program)) return { args: rest, pinned: true };
  if (CLI.test(program)) return { args: rest, pinned: false };
  if (PACKAGE_MANAGER.test(program)) return packageManagerCall(rest);
  const [at = -1] = positionsOfNames(rest);
  const args = rest.slice(at + 1);
  if (PACKAGE_RUNNER.test(program) && CLI.test(rest[at] ?? "")) return { args, pinned: false };
  if (SHELL.test(program) && WRAPPER_SCRIPT.test(rest[at] ?? "")) return { args, pinned: true };
  return null;
}

function programOf(step) {
  const start = step.findIndex((word) => !KEYWORD.test(word));
  const words = start < 0 ? [] : step.slice(start);
  if (!RUNS_ANOTHER_PROGRAM.test(words[0] ?? "")) return words;
  const program = words.findIndex((word) => PROGRAMS.some((known) => known.test(unquote(word))));
  return program < 0 ? [] : words.slice(program);
}

function callsIn(command) {
  return stepsOf(command).flatMap((step) => {
    const substituted = step
      .filter((word) => !word.startsWith("'"))
      .flatMap((word) =>
        [...word.matchAll(/\$\(([^()]*)\)/g)].flatMap(([, inner]) => callsIn(inner)),
      );
    const words = programOf(step);
    const script = words.find((word) => /^(["'])[^]*\s[^]*\1$/.test(word));
    if (SHELL.test(words[0] ?? "") && script) return callsIn(script.slice(1, -1));
    return [...substituted, callOf(words)].filter(Boolean);
  });
}

function hostedWriteOf(args) {
  if (args.some((word) => /^(?:--dry-run|--help|-h|--read-only)$/.test(word))) return null;
  const [group = "", verb = "", name = ""] = positionsOfNames(args).map((at) => args[at]);
  if (READS.test(verb) || /^(?:inspect|logs|issues|pull)$/.test(group)) return null;
  const project = /^(?:projects|orgs)$/.test(group) && verb ? name : remoteOf(args);
  return project === null ? null : { what: `supabase ${group} ${verb}`.trim(), project };
}

function nameOf(ref) {
  const rows = readFileSync(PROJECTS, "utf8").matchAll(/^\|\s*(\w+)\s*\|\s*`([^`]+)`\s*\|/gm);
  const environment = [...rows].find(([, , known]) => known === ref)?.[1];
  return environment
    ? `${environment} (${ref})`
    : `${ref || "a project that it does not name"}, which is not in .claude/rules/supabase-project.md`;
}

function judgeCommand(command) {
  const calls = callsIn(command);
  if (calls.some(({ pinned }) => !pinned)) {
    return [
      "deny",
      `This can run a Supabase CLI that the repo does not pin, and version 2 writes to the linked project. Use ${RIGHT_FORM}, without --remote for the local project.`,
    ];
  }
  const writes = calls.map(({ args }) => hostedWriteOf(args)).filter(Boolean);
  if (writes.length > 1) {
    return ["deny", "Run one hosted write at a time, so the owner answers for each."];
  }
  const [write] = writes;
  return write && ["ask", `${write.what} writes to ${nameOf(write.project)}.`];
}

function judgeMcp(tool, input) {
  const name = tool.split("__").at(-1);
  if (!MCP_WRITES.test(name)) return null;
  if (name === "execute_sql" && !SQL_WRITES.test((input.query ?? "").replaceAll(SQL_TEXT, " "))) {
    return null;
  }
  const history = /^(?:execute_sql|apply_migration)$/.test(name)
    ? ` Deploy a migration with ${RIGHT_FORM.replace("<command>", "db push")}, or no check sees it.`
    : "";
  return ["ask", `${name} writes to ${nameOf(input.project_id ?? "")}.${history}`];
}

const { tool_name: tool, tool_input: input } = JSON.parse(readFileSync(0, "utf8"));
const answer = tool.startsWith("mcp__") ? judgeMcp(tool, input) : judgeCommand(input.command ?? "");

if (answer) {
  const [permissionDecision, permissionDecisionReason] = answer;
  const hookSpecificOutput = {
    hookEventName: "PreToolUse",
    permissionDecision,
    permissionDecisionReason,
  };
  process.stdout.write(JSON.stringify({ hookSpecificOutput }));
}
