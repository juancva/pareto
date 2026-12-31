import { spawnSync } from "node:child_process";
import {
  addDeployed,
  explainHistory,
  explainProblems,
  readDeployed,
  readMigrations,
  saveDeployed,
} from "./check-migration-markers.mjs";

const APPLIED_SQL =
  "select version, array_to_string(statements, ';') as sql from supabase_migrations.schema_migrations";

const [cli, ...command] = process.argv.slice(2);
const flagsOf = (...names) =>
  command.flatMap((word, index) => {
    if (!names.includes(word.split("=")[0])) return [];
    return word.includes("=") || word === "--remote" ? [word] : [word, command[index + 1]];
  });
const target = flagsOf("--remote", "--project-id", "--workdir", "--profile");
const password = flagsOf("--password", "-p");

const runCli = (args, options) =>
  spawnSync("npx", ["--yes", "--loglevel=error", cli, ...args], options);
const versionOf = ({ name }) => name.split("_")[0];

function askProject(args) {
  const { status, stdout } = runCli([...args, "--output-format", "json"], {
    encoding: "utf8",
    maxBuffer: Infinity,
    stdio: ["inherit", "pipe", "inherit"],
  });
  if (status !== 0) throw new Error(`${args[0]} ${args[1]} ended with ${status}. ${stdout.trim()}`);
  return JSON.parse(stdout);
}

const readAppliedVersions = () =>
  askProject(["migration", "list", ...target, ...password])
    .migrations.map(({ remote }) => remote)
    .filter(Boolean);

function readAppliedSql() {
  if (readAppliedVersions().length === 0) return [];
  return askProject(["db", "query", "--read-only", ...target, APPLIED_SQL]).rows;
}

function refuse(...reasons) {
  console.error([...reasons, "Nothing was deployed."].join("\n"));
  process.exit(1);
}

const migrations = readMigrations();
const appliedAmong = (versions) => migrations.filter((file) => versions.includes(versionOf(file)));

const problems = explainProblems(migrations, readDeployed());
if (problems.length > 0) refuse(...problems);

let history;
try {
  history = readAppliedSql();
} catch (error) {
  refuse(`Could not read which migrations the project already ran: ${error.message}`);
}
const differences = explainHistory(migrations, history);
if (differences.length > 0) refuse(...differences);
saveDeployed(addDeployed(appliedAmong(history.map(({ version }) => version)), readDeployed()));

const surviveCtrlCToRecord = () => {};
process.on("SIGINT", surviveCtrlCToRecord);
const { status } = runCli(command, { stdio: "inherit" });

let ran = migrations;
try {
  ran = appliedAmong(readAppliedVersions());
} catch (error) {
  if (status !== 0) {
    console.error(
      "Could not read which migrations ran, so none of this run was recorded. Do not edit any of them. Run the same command again to record them.",
      error,
    );
    process.exit(status ?? 1);
  }
  console.error("Could not read which migrations ran, so all of them were recorded.", error);
}
saveDeployed(addDeployed(ran, readDeployed()));
console.log("Commit supabase/deployed-migrations.json: those migrations can no longer change.");
process.exit(status ?? 1);
