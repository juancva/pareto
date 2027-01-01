import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const CALLED = "insert into private.edge_function_calls (request_id, name, called_at) values";
const ANSWERED = "insert into net._http_response (id, status_code, error_msg) values";
const FAILED_JOBS = `insert into cron.job_run_details (runid, status, command, return_message, start_time)
  values (-1, 'failed', 'select planted()', 'it broke', now()),
    (-2, 'failed', 'select planted()', 'it broke again', now()),
    (-3, 'failed', 'select restarted()', 'server restarted', null)`;
const FILLED_VAULT = `do $$ begin
  perform vault.create_secret('http://nowhere.test', 'project_url');
  perform vault.create_secret('planted', 'secret_key');
end $$`;
const REPORT = "select private.report_background_failures()";
const A_MINUTE_LATER =
  "update private.sent_alerts set sent_at = sent_at - interval '1 minute' where key not like 'cron:%'";

const ofJob = (command: string) => ({
  source: "background.cron",
  message: `The scheduled job ${command} failed`,
  cause: "job failed",
});
const ofFunction = (name: string, cause: string) => ({
  source: "background.edge_function",
  message: `The database called ${name} and it failed`,
  cause,
});

function alertsAfter(...statements: string[]) {
  const answer = runSqlLocally(`
    \\set QUIET on
    begin;
    delete from private.edge_function_calls;
    delete from private.sent_alerts;
    delete from vault.secrets where name in ('project_url', 'secret_key');
    \\o /dev/null
    ${statements.join(";\n")};
    \\o
    select json_build_object(
      'alerts', (select coalesce(json_agg(convert_from(body, 'utf8')::json->'failure' order by id), '[]')
        from net.http_request_queue where url = 'http://nowhere.test/functions/v1/send-security-notice'),
      'calls', (select coalesce(json_agg(name order by request_id), '[]') from private.edge_function_calls),
      'remembered', (select count(*) from private.sent_alerts)
    );
    rollback;
  `);
  return JSON.parse(answer) as { alerts: unknown[]; calls: string[]; remembered: number };
}

describe.skipIf(!RUN)("work that fails in the background (integration)", () => {
  it("alerts once for each function and each job that failed, by its name", () => {
    const { alerts } = alertsAfter(
      FILLED_VAULT,
      `${CALLED} (-1, 'send-welcome-email', now() - interval '3 minutes'),
        (-2, 'send-welcome-email', now() - interval '3 minutes'),
        (-3, 'storage-remove-leftovers', now() - interval '3 minutes')`,
      `${ANSWERED} (-1, 500, null), (-2, 200, null)`,
      FAILED_JOBS,
      REPORT,
      A_MINUTE_LATER,
      REPORT,
    );
    expect(alerts).toHaveLength(4);
    expect(alerts).toEqual(
      expect.arrayContaining([
        ofFunction("send-welcome-email", "500"),
        ofFunction("storage-remove-leftovers", "no answer"),
        ofJob("select planted()"),
        ofJob("select restarted()"),
      ]),
    );
  });

  it("tries again in the next run when the Vault was empty, and then only once", () => {
    const whileEmpty = alertsAfter(FAILED_JOBS, REPORT);
    expect(whileEmpty).toEqual({ alerts: [], calls: [], remembered: 0 });
    const onceFilled = alertsAfter(
      FAILED_JOBS,
      REPORT,
      FILLED_VAULT,
      REPORT,
      A_MINUTE_LATER,
      REPORT,
    );
    expect(onceFilled.alerts).toHaveLength(2);
  });

  it("tells of a repeat only after a minute, and another failure at once", () => {
    const report = (message: string) => `select private.report_failure('test', '${message}', 'X')`;
    const { alerts } = alertsAfter(
      FILLED_VAULT,
      report("first"),
      report("first"),
      report("second"),
      A_MINUTE_LATER,
      report("first"),
    );
    expect(alerts).toMatchObject([
      { message: "first" },
      { message: "second" },
      { message: "first" },
    ]);
  });

  it("alerts of the job that a restart cut before the purge deletes its record", () => {
    const { alerts } = alertsAfter(
      FILLED_VAULT,
      FAILED_JOBS,
      "do $$ begin perform private.purge_expired_rows(); end $$",
    );
    expect(alerts).toContainEqual(ofJob("select restarted()"));
  });

  it("forgets an alert after two days", () => {
    const { remembered } = alertsAfter(
      `insert into private.sent_alerts (key, sent_at) values
        ('old', now() - interval '49 hours'), ('recent', now() - interval '47 hours')`,
      "do $$ begin perform private.purge_expired_rows(); end $$",
    );
    expect(remembered).toBe(1);
  });

  it("waits for a call that may still be answered", () => {
    const report = alertsAfter(FILLED_VAULT, `${CALLED} (-1, 'send-welcome-email', now())`, REPORT);
    expect(report).toEqual({ alerts: [], calls: ["send-welcome-email"], remembered: 0 });
  });

  it("sends no alert of an alert that failed", () => {
    const report = alertsAfter(
      FILLED_VAULT,
      `${CALLED} (-1, 'send-security-notice', now() - interval '3 minutes')`,
      `${ANSWERED} (-1, 503, null)`,
      REPORT,
    );
    expect(report).toEqual({ alerts: [], calls: [], remembered: 0 });
  });
});
