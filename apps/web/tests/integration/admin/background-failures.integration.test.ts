import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const CALLED = "insert into private.edge_function_calls (request_id, name, called_at) values";
const ANSWERED = "insert into net._http_response (id, status_code, error_msg) values";
const FAILED_JOB = `insert into cron.job_run_details (runid, status, command, return_message, start_time)
  values (-1, 'failed', 'select planted()', 'it broke', now()),
    (-2, 'failed', 'select restarted()', 'server restarted', null)`;

function reportAfter(...failures: string[]) {
  return reportedBy("report_background_failures", failures);
}

function reportedBy(first: string, failures: string[]) {
  const answer = runSqlLocally(`
    \\set QUIET on
    begin;
    delete from private.edge_function_calls;
    delete from vault.secrets where name in ('project_url', 'secret_key');
    do $$ begin
      perform vault.create_secret('http://nowhere.test', 'project_url');
      perform vault.create_secret('planted', 'secret_key');
    end $$;
    ${failures.join(";\n")};
    \\o /dev/null
    select private.${first}();
    select private.report_background_failures();
    \\o
    select json_build_object(
      'logged', (select coalesce(json_agg(context - 'called_at' - 'run_id' order by source, id), '[]')
        from public.system_logs where created_at = now() and source like 'background.%'),
      'calls', (select coalesce(json_agg(name), '[]') from private.edge_function_calls)
    );
    rollback;
  `);
  return JSON.parse(answer) as { logged: unknown[]; calls: string[] };
}

describe.skipIf(!RUN)("work that fails in the background (integration)", () => {
  it("is logged once and told to the operator, whether a function or a job failed", () => {
    const report = reportAfter(
      `${CALLED} (-1, 'send-welcome-email', now() - interval '3 minutes'),
        (-2, 'send-welcome-email', now() - interval '3 minutes'),
        (-3, 'storage-remove-leftovers', now() - interval '3 minutes')`,
      `${ANSWERED} (-1, 500, null), (-2, 200, null)`,
      FAILED_JOB,
    );
    expect(report).toEqual({
      logged: [
        { command: "select planted()", error: "it broke" },
        { command: "select restarted()", error: "server restarted" },
        { name: "send-welcome-email", status: 500, error: "no answer" },
        { name: "storage-remove-leftovers", status: null, error: "no answer" },
      ],
      calls: ["send-security-notice"],
    });
  });

  it("logs the job that a restart cut before the purge deletes its record", () => {
    const { logged } = reportedBy("purge_expired_rows", [FAILED_JOB]);
    expect(logged).toContainEqual({ command: "select restarted()", error: "server restarted" });
  });

  it("waits for a call that may still be answered", () => {
    const report = reportAfter(`${CALLED} (-1, 'send-welcome-email', now())`);
    expect(report).toEqual({ logged: [], calls: ["send-welcome-email"] });
  });

  it("logs an alert that failed without sending another", () => {
    const report = reportAfter(
      `${CALLED} (-1, 'send-security-notice', now() - interval '3 minutes')`,
      `${ANSWERED} (-1, 503, null)`,
    );
    expect(report).toEqual({
      logged: [{ name: "send-security-notice", status: 503, error: "no answer" }],
      calls: [],
    });
  });
});
