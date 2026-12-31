import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

const MAX_DOC_WORDS = 12_300;

const approvedSqlComments = {
  "supabase/migrations/20260101000100_accounts.sql": 2,
  "supabase/migrations/20260101000400_logs.sql": 1,
  "supabase/migrations/20260101000900_user_administration.sql": 3,
  "supabase/migrations/20260101001000_realtime.sql": 1,
  "supabase/migrations/20261230225243_export_admin_users.sql": 1,
  "supabase/migrations/20261230233549_share_app_role_change.sql": 1,
  "supabase/migrations/20261231003641_pause_password_after_wrong_tries.sql": 1,
  "supabase/migrations/20261231071901_limit_calls_per_person.sql": 2,
};

const SQL_TOKEN =
  /\$re\$[\s\S]*?\$re\$|\be'(?:[^'\\]|\\[\s\S]|'')*'|'(?:[^']|'')*'|"(?:[^"]|"")*"|--[^\n]*|\/\*[\s\S]*?\*\/|\bcomment\s+on\b/gi;
const REPLACES_MARKER = /^-- replaces \w+ from \d{14}_\w+\.sql$/;

export function findSqlComments(sql) {
  return [...sql.matchAll(SQL_TOKEN)]
    .filter(([token]) => /^(?:--|\/\*|comment)/i.test(token) && !REPLACES_MARKER.test(token.trim()))
    .map(({ index }) => sql.slice(0, index).split("\n").length);
}

export function checkSqlComments(files, approved) {
  const problems = [];
  for (const { name, text } of files) {
    const lines = findSqlComments(text);
    const allowed = approved[name] ?? 0;
    if (lines.length > allowed) {
      problems.push(
        `${name}: has ${lines.length} comments and ${allowed} approved (lines ${lines.join(", ")}). ` +
          "Delete the new one and put the reason in a name, a constraint or a test that fails without it: a comment stays when the code changes, and then it misleads. " +
          "Only what none of them can say may stay, as a new count in approvedSqlComments (scripts/check-prose.mjs) that the owner approves.",
      );
    } else if (lines.length < allowed) {
      problems.push(
        `${name}: has fewer comments than approvedSqlComments (scripts/check-prose.mjs) allows. Lower its count there.`,
      );
    }
  }
  const names = new Set(files.map(({ name }) => name));
  for (const name of Object.keys(approved)) {
    if (!names.has(name)) problems.push(`${name}: is gone. Remove it from approvedSqlComments.`);
  }
  return problems;
}

export const countWords = (text) =>
  text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

export function checkDocWords(docs, max) {
  const counts = docs.map(({ name, text }) => ({ name, words: countWords(text) }));
  const total = counts.reduce((sum, { words }) => sum + words, 0);
  if (total <= max) return [];
  const longest = counts
    .toSorted((a, b) => b.words - a.words)
    .slice(0, 5)
    .map(({ name, words }) => `${name} (${words})`)
    .join(", ");
  return [
    `The docs have ${total} words and the limit is ${max}. Delete what the code, a test or a check already says. ` +
      `The longest: ${longest}. If every word is needed, raise MAX_DOC_WORDS (scripts/check-prose.mjs) in the same commit and say why in its message.`,
  ];
}

function readTracked(...patterns) {
  return execFileSync("git", ["ls-files", "-z", "--deduplicate", "--", ...patterns], {
    cwd: ROOT,
    encoding: "utf8",
  })
    .split("\0")
    .filter((name) => name && lstatSync(join(ROOT, name), { throwIfNoEntry: false })?.isFile())
    .map((name) => ({ name, text: readFileSync(join(ROOT, name), "utf8") }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = [
    ...checkSqlComments(readTracked("*.sql"), approvedSqlComments),
    ...checkDocWords(readTracked("*.md", "*.mdx", ":!.agents/skills/shadcn"), MAX_DOC_WORDS),
  ];
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
  console.log("The SQL has only approved comments, and the docs are within their word limit.");
}
