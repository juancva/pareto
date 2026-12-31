import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const CONFIG = resolve(__dirname, "../../../../supabase/config.toml");
const OPTIONS = { encoding: "utf8", timeout: 20_000, maxBuffer: 16 * 1024 * 1024 } as const;

function psqlArguments(): string[] {
  const projectId = /^project_id = "([^"]+)"/m.exec(readFileSync(CONFIG, "utf8"))?.[1];
  return [
    ...["exec", "-i", `supabase_db_${projectId}`],
    ...["psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At"],
  ];
}

export function runSqlLocally(sql: string): string {
  return execFileSync("docker", psqlArguments(), { ...OPTIONS, input: sql }).trim();
}

export async function holdInTransaction(sql: string): Promise<() => Promise<void>> {
  const holding = Promise.withResolvers<void>();
  const ended = Promise.withResolvers<void>();
  const session = execFile("docker", psqlArguments(), OPTIONS, (error) => {
    if (error) ended.reject(error);
    else ended.resolve();
  });
  ended.promise.catch(holding.reject);
  session.stdout?.on("data", (output: string) => {
    if (output.includes("is holding")) holding.resolve();
  });
  session.stdin?.write(`begin;\n${sql};\n\\echo is holding\n`);
  await holding.promise;
  return () => {
    session.stdin?.end("rollback;\n");
    return ended.promise;
  };
}

export function commitOnceSomeoneWaits(sql: string, sqlOnceTheyWait = ""): Promise<void> {
  return new Promise((done, fail) => {
    const session = execFile("docker", psqlArguments(), OPTIONS, (error) =>
      error ? fail(error) : done(),
    );
    session.stdin?.end(`
      begin;
      ${sql};
      set local application_name = 'waits-for-a-blocked-session';
      do $$
      begin
        for attempt in 1..200 loop
          perform pg_stat_clear_snapshot();
          if exists (
            select 1 from pg_stat_activity where pg_backend_pid() = any(pg_blocking_pids(pid))
          ) then
            return;
          end if;
          perform pg_sleep(0.05);
        end loop;
        raise exception 'nobody waited for this transaction';
      end $$;
      ${sqlOnceTheyWait};
      commit;
    `);
  });
}

export const isHoldingItsLocks = () =>
  runSqlLocally(
    "select count(*) from pg_stat_activity where application_name = 'waits-for-a-blocked-session' and wait_event = 'PgSleep'",
  ) === "1";
