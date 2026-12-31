import { spawnSync } from "node:child_process";
import {
  addDeployed,
  explainProblems,
  readDeployed,
  readMigrations,
  saveDeployed,
} from "./check-migration-markers.mjs";

const ONLY_TO_APPLY = new Set([
  "--include-all",
  "--include-roles",
  "--include-seed",
  "--skip-vault",
]);

const [cli, ...command] = process.argv.slice(2);
const verb = command.findIndex((word, index) =>
  ["db push", "migration up", "migrations up"].includes(`${word} ${command[index + 1]}`),
);
const target = command.toSpliced(verb, 2).filter((argument) => !ONLY_TO_APPLY.has(argument));
const runCli = (args, stdio) =>
  spawnSync("npx", ["--yes", "--loglevel=error", cli, ...args], { encoding: "utf8", stdio });

const migrations = readMigrations();
const problems = explainProblems(migrations, readDeployed());
if (problems.length > 0) {
  console.error([...problems, "Nothing was deployed."].join("\n"));
  process.exit(1);
}

function readApplied() {
  const history = runCli(
    ["migration", "list", ...target, "--output-format", "json"],
    ["inherit", "pipe", "inherit"],
  );
  if (history.status !== 0) throw new Error(`migration list ended with ${history.status}`);
  const applied = new Set(JSON.parse(history.stdout).migrations.map(({ remote }) => remote));
  return migrations.filter(({ name }) => applied.has(name.split("_")[0]));
}

const surviveCtrlCToRecord = () => {};
process.on("SIGINT", surviveCtrlCToRecord);
const { status } = runCli(command, "inherit");

let ran = migrations;
try {
  ran = readApplied();
} catch (error) {
  if (status !== 0) {
    console.error(
      "Could not read which migrations ran, so none was recorded. Do not edit any of them. Run the same command again to record them.",
      error,
    );
    process.exit(status ?? 1);
  }
  console.error("Could not read which migrations ran, so all of them were recorded.", error);
}
saveDeployed(addDeployed(ran, readDeployed()));
console.log("Commit supabase/deployed-migrations.json: those migrations can no longer change.");
process.exit(status ?? 1);
