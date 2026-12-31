import { describe, expect, it } from "vitest";
import { EMAIL_SEND_SETTINGS } from "@/lib/emails/email-templates";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const REQUIRED = [
  {
    what: "active scheduled jobs",
    names: ["cleanup-orphan-user-files", "purge-expired-rows", "report-background-failures"],
    present: "select jobname from cron.job where active",
  },
  {
    what: "app settings",
    names: ["auth_magic_link_enabled", ...EMAIL_SEND_SETTINGS],
    present: "select key from public.app_settings where deleted_at is null",
  },
  {
    what: "enabled triggers on the tables of Supabase Auth",
    names: [
      "on_auth_session_created",
      "on_auth_user_created",
      "on_auth_user_created_confirmed",
      "on_auth_user_email_change_requested",
      "on_auth_user_email_changed",
      "on_auth_user_email_confirmed",
      "on_auth_user_email_proved",
      "on_auth_user_first_confirmed",
      "on_auth_user_password_changed",
      "on_auth_user_password_set",
      "on_auth_user_replaced_login",
      "on_auth_user_retire_binding",
      "on_auth_user_soft_retire_binding",
    ],
    present: `select tgname from pg_trigger
      where tgrelid in ('auth.users'::regclass, 'auth.sessions'::regclass) and tgenabled = 'O'`,
  },
];

describe.skipIf(!RUN)("what fails in silence when it is missing (integration)", () => {
  it.each(REQUIRED)("the $what exist", ({ names, present }) => {
    expect(runSqlLocally(present).split("\n")).toEqual(expect.arrayContaining(names));
  });

  it("every function in a schema of ours has an empty search_path", () => {
    const withoutOne = runSqlLocally(`
      select pg_proc.oid::regprocedure from pg_proc
      join pg_namespace on pg_namespace.oid = pronamespace
      where nspowner in ('postgres'::regrole, 'pg_database_owner'::regrole)
        and nspname <> 'extensions'
        and not coalesce(proconfig, '{}') @> array['search_path=""']
    `);
    expect(
      withoutOne,
      "Add set search_path = '' and name the schema of everything: without it, a temporary object with the expected name runs in place of ours.",
    ).toBe("");
  });

  it("every function that nobody calls through the API is in private", () => {
    const uncallable = runSqlLocally(`
      select oid::regprocedure from pg_proc
      where pronamespace = 'public'::regnamespace and not exists (
        select 1 from unnest(array['anon', 'authenticated', 'service_role', 'supabase_auth_admin']) role
        where has_function_privilege(role, pg_proc.oid, 'execute')
      )
    `);
    expect(uncallable).toBe("");
  });
});
