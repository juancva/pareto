import { readFileSync } from "node:fs";

const LISTS = String.raw`(?:exceptions|authorization-callers)\.ts\b`;
const FOLDER = String.raw`packages/hooks`;
const LIST_PATH = new RegExp(`(?:^|/)${FOLDER}/${LISTS}$`, "i");
const NAMES_A_LIST = new RegExp(
  String.raw`(?:^|[\s"'=:/(])${LISTS}|${FOLDER}/?(?=["'\s]|$)|${FOLDER}/[^\s"'/]*\*|${FOLDER}/\{[^\s"'}]*(?:exceptions|authorization-callers)`,
  "i",
);
const REDIRECTS_TO_A_LIST = new RegExp(String.raw`>\|?\s*["']?(?:[^\s"'|;&<>]*/)?${LISTS}`, "i");
const WRITES_FILES = /^(?:tee|mv|rm|unlink|truncate|dd|patch|rsync|install|ln|oxfmt|prettier)$/;
const EDITS_IN_PLACE = /\s(?:-[a-z]*i|--in-place)/i;
const GIT_WRITES = /\bgit\b.*\s(?:checkout|restore|apply|rm|mv|reset)\b/;
const SCRIPT_WRITES =
  /write_(?:text|bytes)|writeFile|appendFile|createWriteStream|copyFile|\.write\(|\brename|unlink|rmSync|open\([^)]*["'][wax]b?\+?["']/i;

const WHO_DECIDES =
  "This file takes a read out of the realtime checks, so only the owner can allow a change to it.";

function answer(permissionDecision, whatToDo) {
  const hookSpecificOutput = {
    hookEventName: "PreToolUse",
    permissionDecision,
    permissionDecisionReason: `${WHO_DECIDES} ${whatToDo}`,
  };
  process.stdout.write(JSON.stringify({ hookSpecificOutput }));
}

function fillVariables(command) {
  const values = [...command.matchAll(/(?:^|[\s;&])(\w+)=(["']?)([^\s"';&]+)\2/g)];
  return values.reduce(
    (text, [, name, , value]) =>
      text.replaceAll(new RegExp(String.raw`\$(?:\{${name}\}|${name}\b)`, "g"), () => value),
    command,
  );
}

function writesFiles(step) {
  const words = step.trim().split(/\s+/);
  const program = words.find((word) => !/^(?:sudo|env|xargs|npx|command|\w+=.*)$/.test(word)) ?? "";
  const name = program.split("/").at(-1);
  if (name === "cp") return NAMES_A_LIST.test(words.at(-1));
  if (/^(?:sed|perl|awk|gawk|ruby)$/.test(name)) return EDITS_IN_PLACE.test(step);
  return WRITES_FILES.test(name) || GIT_WRITES.test(step);
}

function changesAList(rawCommand) {
  const command = fillVariables(rawCommand);
  if (!NAMES_A_LIST.test(command)) return false;
  if (REDIRECTS_TO_A_LIST.test(command) || SCRIPT_WRITES.test(command)) return true;
  return command.split(/[;|&\n]+/).some((step) => NAMES_A_LIST.test(step) && writesFiles(step));
}

const { tool_input: input = {}, permission_mode: mode } = JSON.parse(readFileSync(0, "utf8"));
const ownerTurnedPromptsOff = mode === "bypassPermissions";

if (ownerTurnedPromptsOff) process.exit(0);

if (LIST_PATH.test(input.file_path ?? input.notebook_path ?? "")) {
  answer(
    "ask",
    "If the owner says no or is not there, stop and report the entry you need and why.",
  );
} else if (changesAList(input.command ?? "")) {
  answer(
    "deny",
    "Use the Edit tool, so the owner is asked. Do not write it through the shell, a script or Git.",
  );
}
