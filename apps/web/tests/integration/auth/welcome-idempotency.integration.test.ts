import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const MIGRATION = join(
  __dirname,
  "../../../../../supabase/migrations/20261227035654_remember_the_welcome_on_the_profile.sql",
);

const TRIGGER_OF_THAT_TIME = `create trigger broadcast_profile_update after update on public.profiles
  for each row execute function public.set_updated_at()`;

const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

describe.skipIf(!RUN)("welcome email idempotency (integration)", () => {
  let admin: SupabaseClient;
  let userId: string;
  const email = `welcome-${RUN_ID}@example.test`;

  beforeAll(async () => {
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: "Password123!",
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`createUser failed: ${error?.message ?? "no user returned"}`);
    }
    userId = data.user.id;
  });

  afterAll(async () => {
    await deleteTestUser(admin, userId);
  });

  it("the migration copies the date of a welcome sent before it, of no other email, and leaves updated_at alone", () => {
    const stored = runSqlLocally(`
        \\set QUIET on
        begin;
        alter table public.profiles drop column welcomed_at;
        ${TRIGGER_OF_THAT_TIME};
        insert into public.email_logs (to_email, subject, template, user_id, created_at)
        values ('${email}', 'Welcome', 'welcome', '${userId}', '2026-01-02T00:00:00Z'),
          ('${email}', 'Other', 'other', '${userId}', '2026-01-03T00:00:00Z');
        ${readFileSync(MIGRATION, "utf8")}
        select extract(epoch from welcomed_at)::bigint, updated_at < pg_catalog.now()
          from public.profiles where id = '${userId}';
        rollback;
      `);
    expect(stored).toBe(`${Date.parse("2026-01-02T00:00:00Z") / 1000}|t`);
  });

  it("has_welcome_email is false before any welcome log", async () => {
    const { data, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
    expect(error).toBeNull();
    expect(data).toBe(false);
  });

  it("logs the first welcome email and flips has_welcome_email to true", async () => {
    const { error: logError } = await admin.rpc("log_email", {
      p_to_email: email,
      p_subject: "Welcome",
      p_template: "welcome",
      p_status: "sent",
      p_user_id: userId,
    });
    expect(logError).toBeNull();

    const { data: has, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
    expect(error).toBeNull();
    expect(has).toBe(true);
  });

  it("rejects a duplicate welcome insert with a 23505 unique violation", async () => {
    const { error } = await admin.rpc("log_email", {
      p_to_email: email,
      p_subject: "Welcome again",
      p_template: "welcome",
      p_status: "sent",
      p_user_id: userId,
    });
    expect(error).not.toBeNull();
    expect(error?.code).toBe("23505");
  });

  it("keeps exactly one welcome row for the user", async () => {
    const { count, error } = await admin
      .from("email_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("template", "welcome");
    expect(error).toBeNull();
    expect(count).toBe(1);
  });

  it("still remembers the welcome after the log of the email expires", async () => {
    const purged = runSqlLocally(`
      \\set QUIET on
      begin;
      set local app.purge_context = 'true';
      delete from public.email_logs where user_id = '${userId}' returning template;
      commit;
    `);
    expect(purged).toBe("welcome");
    const { data, error } = await admin.rpc("has_welcome_email", { p_user_id: userId });
    expect(error).toBeNull();
    expect(data).toBe(true);
  });
});
