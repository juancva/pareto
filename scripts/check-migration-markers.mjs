import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const MIGRATIONS_DIR = fileURLToPath(new URL("../supabase/migrations", import.meta.url));

const DEPLOYED_FILE = fileURLToPath(
  new URL("../supabase/deployed-migrations.json", import.meta.url),
);

const DEFINITION =
  /\bcreate\s+(?:or\s+replace\s+)?(?:function|(?:materialized\s+|recursive\s+)?view)\s+(?:if\s+not\s+exists\s+)?(?:"?(\w+)"?\s*\.\s*)?"?(\w+)"?/gi;

function definedNames(sql) {
  const code = sql.replace(/^\s*--.*$/gm, "");
  const names = new Map();
  for (const [, schema = "public", name] of code.matchAll(DEFINITION)) {
    names.set(`${schema}.${name}`.toLowerCase(), name);
  }
  return names;
}

export function findMissingMarkers(migrations) {
  const newestDefinition = new Map();
  const missing = [];

  for (const { name: file, sql } of migrations.toSorted((a, b) => (a.name < b.name ? -1 : 1))) {
    const lines = new Set(sql.split("\n").map((line) => line.trim()));

    for (const [key, name] of definedNames(sql)) {
      const marker = `-- replaces ${name} from ${newestDefinition.get(key)}`;
      if (newestDefinition.has(key) && !lines.has(marker)) {
        missing.push({ file, marker });
      }
      newestDefinition.set(key, file);
    }
  }
  return missing;
}

export function findFutureDates(names, now) {
  const currentTime = now.toISOString().replace(/\D/g, "").slice(0, 14);
  return names.filter((name) => name.slice(0, currentTime.length) > currentTime);
}

const digest = (sql) => createHash("sha256").update(sql).digest("hex");
const digestsOf = (migrations) =>
  Object.fromEntries(migrations.map(({ name, sql }) => [name, digest(sql)]));

export function findChangedSinceDeploy(migrations, deployed) {
  const present = digestsOf(migrations);
  return Object.keys(deployed).filter((name) => present[name] !== deployed[name]);
}

export const addDeployed = (migrations, deployed) => ({ ...digestsOf(migrations), ...deployed });

export const readMigrations = () =>
  readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .map((name) => ({ name, sql: readFileSync(join(MIGRATIONS_DIR, name), "utf8") }));

export function readDeployed() {
  try {
    return JSON.parse(readFileSync(DEPLOYED_FILE, "utf8"));
  } catch (error) {
    console.error(
      `Restore supabase/deployed-migrations.json from git: without it nothing protects the migrations that already ran. ${error.message}`,
    );
    process.exit(1);
  }
}

export const saveDeployed = (deployed) =>
  writeFileSync(
    DEPLOYED_FILE,
    `${JSON.stringify(deployed, Object.keys(deployed).toSorted(), 2)}\n`,
  );

const SEPARATORS = /^[\s;]+/;

function isWhatRan(sql, statements) {
  let rest = sql;
  for (const statement of statements) {
    rest = rest.replace(SEPARATORS, "");
    const ran = statement.trim();
    if (!rest.startsWith(ran)) return false;
    rest = rest.slice(ran.length);
  }
  return rest.replace(SEPARATORS, "") === "";
}

export const explainHistory = (migrations, history) =>
  history.flatMap(({ version, statements }) => {
    const file = migrations.find(({ name }) => name.startsWith(`${version}_`));
    if (!file) {
      return `${version}: the project ran it and it has no file here. Create supabase/migrations/${version}_<name>.sql with the SQL that supabase_migrations.schema_migrations keeps for it.`;
    }
    if (statements === null || isWhatRan(file.sql, statements)) return [];
    return `${file.name}: the project ran another version of it, and will not run it again. Restore that version and put the change in a new migration.`;
  });

export const explainProblems = (migrations, deployed) => [
  ...findMissingMarkers(migrations).map(
    ({ file, marker }) =>
      `${file}: start from the newest definition, then add this line: ${marker}`,
  ),
  ...findFutureDates(
    migrations.map(({ name }) => name),
    new Date(),
  ).map(
    (file) => `${file}: its date has not happened yet. Create it with pnpm supabase:migration:new`,
  ),
  ...findChangedSinceDeploy(migrations, deployed).map(
    (file) =>
      `${file}: it already ran in a hosted project, which will not run it again. Restore it from git and put the change in a new migration. Never join migrations in a schema dump: it loses function revokes, policies outside public, cron jobs and the rows of app_settings.`,
  ),
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = explainProblems(readMigrations(), readDeployed());
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(
    "No migration is dated in the future or changed after its deploy, and each one names the source of what it redefines.",
  );
}
