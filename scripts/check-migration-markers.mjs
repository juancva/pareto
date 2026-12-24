import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const LAST_EXEMPT_MIGRATION = "20261222060000";
const MIGRATIONS_DIR = fileURLToPath(new URL("../supabase/migrations", import.meta.url));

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
    const isExempt = file.slice(0, LAST_EXEMPT_MIGRATION.length) <= LAST_EXEMPT_MIGRATION;

    for (const [key, name] of definedNames(sql)) {
      const marker = `-- replaces ${name} from ${newestDefinition.get(key)}`;
      if (!isExempt && newestDefinition.has(key) && !lines.has(marker)) {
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const migrations = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .map((name) => ({ name, sql: readFileSync(join(MIGRATIONS_DIR, name), "utf8") }));

  const missing = findMissingMarkers(migrations);
  for (const { file, marker } of missing) {
    console.error(`${file}: start from the newest definition, then add this line: ${marker}`);
  }
  const future = findFutureDates(
    migrations.map(({ name }) => name),
    new Date(),
  );
  for (const file of future) {
    console.error(
      `${file}: its date has not happened yet. Create it with pnpm supabase:migration:new`,
    );
  }
  if (missing.length + future.length > 0) process.exit(1);
  console.log("Every migration has a real date and names the source of what it redefines.");
}
