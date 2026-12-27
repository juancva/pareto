// @vitest-environment node

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const ROOT = join(__dirname, "../../../../..");
const MIGRATIONS = join(ROOT, "supabase/migrations");
const PROBE = join(ROOT, "scripts/verify-post-squash-hardening.sql");
const FUNCTION_DEFINITION =
  /\bcreate\s+(?:or\s+replace\s+)?function\s+"?public"?\s*\.\s*"?(\w+)"?\s*\(/gi;
const TYPE_ALIASES: Record<string, string> = {
  timestamptz: "timestamp with time zone",
  int: "integer",
  bool: "boolean",
};

function readParameters(sql: string, start: number): string[] {
  const parameters = [""];
  let depth = 0;
  for (const character of sql.slice(start)) {
    if (character === ")" && depth === 0) break;
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (character === "," && depth === 0) parameters.push("");
    else parameters[parameters.length - 1] += character;
  }
  return parameters.map((parameter) => parameter.trim()).filter(Boolean);
}

function typeOf(parameter: string): string {
  const type = parameter
    .replaceAll('"', "")
    .replace(/\s+(?:default\s|=)[\s\S]*$/i, "")
    .replace(/^\w+\s+/, "")
    .toLowerCase();
  return TYPE_ALIASES[type] ?? type;
}

function newestSignatures(): Map<string, string> {
  const signatures = new Map<string, string>();
  for (const file of readdirSync(MIGRATIONS).sort()) {
    const sql = readFileSync(join(MIGRATIONS, file), "utf8").replace(/^\s*--.*$/gm, "");
    for (const match of sql.matchAll(FUNCTION_DEFINITION)) {
      const types = readParameters(sql, match.index + match[0].length).map(typeOf);
      const [, name = ""] = match;
      signatures.set(name, `public.${name}(${types.join(", ")})`);
    }
  }
  return signatures;
}

it("tells how to restore each grant without naming a migration, because a later one can replace it", () => {
  const probe = readFileSync(PROBE, "utf8");
  expect(probe.match(/\b\d{14}_\w+|\w+ migration\b/g)).toBeNull();
});

it("names every function by its newest signature, because Postgres fails on one that was dropped", () => {
  const newest = newestSignatures();
  const named = [...readFileSync(PROBE, "utf8").matchAll(/'(public\.(\w+)\([^']*\))'/g)];
  expect(named.length).toBeGreaterThan(50);
  expect(named.map(([, signature]) => signature)).toEqual(
    named.map(([, , name = ""]) => newest.get(name)),
  );
});
