import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const CONFIG = resolve(__dirname, "../../../../supabase/config.toml");

export function runSqlLocally(sql: string): string {
  const projectId = /^project_id = "([^"]+)"/m.exec(readFileSync(CONFIG, "utf8"))?.[1];
  return execFileSync(
    "docker",
    [
      ...["exec", "-i", `supabase_db_${projectId}`],
      ...["psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At"],
    ],
    { input: sql, encoding: "utf8", timeout: 20_000 },
  ).trim();
}
