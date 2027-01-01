import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const POLICIES = [
  "public.user_files: user_files_select, SELECT to {authenticated}",
  "realtime.messages: Profile topic owner only, SELECT to {authenticated}",
  "realtime.messages: Public topic everyone, SELECT to {anon,authenticated}",
  "storage.objects: User or admin can delete avatar, DELETE to {authenticated}",
  "storage.objects: User or admin can list avatars, SELECT to {authenticated}",
  "storage.objects: User or admin can upload avatar, INSERT to {authenticated}",
  "storage.objects: files_select, SELECT to {authenticated}",
];

const USES_OF_THE_LOGIN_ID = `
  select policyname from pg_policies
  where schemaname in ('public', 'storage', 'realtime')
    and concat_ws(' ', qual, with_check) ~* 'auth\\.uid\\s*\\('
  union all
  select proname from pg_proc
  where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosrc ~* 'auth\\.uid\\s*\\('
`;

const reportedAfter = (mistake: string, query: string) =>
  runSqlLocally(`\\set QUIET on
    begin;
    ${mistake};
    ${query};
    rollback;
  `);

describe.skipIf(!RUN)("row security policies (integration)", () => {
  it("are these and no other", () => {
    const policies = runSqlLocally(`
      select format('%s.%s: %s, %s to %s', schemaname, tablename, policyname, cmd, roles)
      from pg_policies where schemaname <> 'cron'
    `);
    expect(
      policies.split("\n").sort(),
      "A policy on a table of an organization ships with a test that reads and writes it as a member of another one.",
    ).toEqual(POLICIES);
  });

  it("and the functions ask for the actor, because auth.uid() is the id of the login", () => {
    expect(runSqlLocally(USES_OF_THE_LOGIN_ID)).toBe("");
    const mistake = `create policy by_login on public.profiles for select using (id = auth.uid());
      create function private.by_login() returns uuid language sql set search_path = ''
        as 'select auth.uid()'`;
    expect(reportedAfter(mistake, USES_OF_THE_LOGIN_ID)).toBe("by_login\nby_login");
  });
});
