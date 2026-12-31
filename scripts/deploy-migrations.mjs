import { spawnSync } from "node:child_process";
import {
  addDeployed,
  explainProblems,
  readDeployed,
  readMigrations,
  saveDeployed,
} from "./check-migration-markers.mjs";

const ONLY_TO_APPLY = new Set([
  "db",
  "push",
  "migration",
  "migrations",
  "up",
  "--include-all",
  "--include-roles",
  "--include-seed",
  "--skip-vault",
]);

const [cli, ...command] = process.argv.slice(2);
const target = command.filter((argument) => !ONLY_TO_APPLY.has(argument));
const runCli = (args, stdio) =>
  spawnSync("npx", ["--yes", "--loglevel=error", cli, ...args], { encoding: "utf8", stdio });

const migrations = readMigrations();
const problems = explainProblems(migrations, readDeployed());
if (problems.length > 0) {
  console.error([...problems, "Nothing was deployed."].join("\n"));
  process.exit(1);
}

const { status } = runCli(command, "inherit");

const history = runCli(
  ["migration", "list", ...target, "--output-format", "json"],
  ["inherit", "pipe", "inherit"],
);
try {
  const applied = new Set(JSON.parse(history.stdout).migrations.map(({ remote }) => remote));
  const ran = migrations.filter(({ name }) => applied.has(name.split("_")[0]));
  saveDeployed(addDeployed(ran, readDeployed()));
  console.log("Commit supabase/deployed-migrations.json: those migrations can no longer change.");
} catch (error) {
  console.error(
    "Could not read which migrations ran, so none was recorded. Do not edit any of them. Run the same command again to record them.",
    error,
  );
  process.exit(status || 1);
}
process.exit(status ?? 1);
