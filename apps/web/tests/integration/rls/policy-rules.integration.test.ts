import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const HEARD_TOPICS = ["Profile topic owner only", "Public topic everyone"];

const LEAKY_STORAGE_POLICIES = `
  select policyname from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and (
      roles <> '{authenticated}'
      or exists (
        select from unnest(array[qual, with_check]) as rule
        where not case
          when rule ~ '''files''' and rule !~ 'user_files file\\s+WHERE .*file\\.deleted_at IS NULL' then false
          else regexp_replace(rule, ' OR \\( SELECT (public\\.)?is_admin\\(\\) AS is_admin\\)', '') !~ ' OR '
            and rule ~ 'foldername\\(name\\)\\)\\[1\\] = \\(\\( SELECT (public\\.)?get_my_actor_id\\(\\)'
        end
      )
    )
`;

const WRITES_TO_PRIVATE_FILES = `
  select policyname from pg_policies
  where schemaname = 'storage' and tablename = 'objects' and cmd <> 'SELECT'
    and concat_ws(' ', qual, with_check) ~ '''files'''
`;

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

describe.skipIf(!RUN)("policies outside the tables of the app (integration)", () => {
  it("open the two realtime topics and no other", () => {
    const names = runSqlLocally(`
      select policyname from pg_policies
      where schemaname = 'realtime' and tablename = 'messages' order by policyname
    `);
    expect(names.split("\n")).toEqual(HEARD_TOPICS);
  });

  it("let only an active user into their own folder, and a private file only while its row is live", () => {
    expect(runSqlLocally(LEAKY_STORAGE_POLICIES)).toBe("");
  });

  it("would report every storage policy that leaks files", () => {
    const leaks = [
      "for all to authenticated using (bucket_id = 'files')",
      "for select using (bucket_id in ('avatars', 'files'))",
      "for select to authenticated using ((storage.foldername(name))[1] is not null)",
      "for all to authenticated using (bucket_id <> 'avatars' or (select public.is_admin()))",
      "for select to authenticated using ((storage.foldername(name))[1] = (select public.get_my_actor_id())::text or bucket_id = 'avatars')",
      "for select to authenticated using (bucket_id = 'avatars')",
      "for select to authenticated using (bucket_id = 'files' and (storage.foldername(name))[1] = (select public.get_my_actor_id())::text)",
    ].map((rule, index) => ({ name: `leak_${index}`, rule }));
    const policies = leaks.map(
      ({ name, rule }) => `create policy ${name} on storage.objects ${rule}`,
    );
    const reported = reportedAfter(policies.join(";\n"), LEAKY_STORAGE_POLICIES).split("\n");
    expect(leaks.filter(({ name }) => !reported.includes(name))).toEqual([]);
  });

  it("let nobody upload a private file without a signed URL", () => {
    expect(runSqlLocally(WRITES_TO_PRIVATE_FILES)).toBe("");
    const upload = `create policy upload on storage.objects for insert to authenticated
      with check (bucket_id = 'files')`;
    expect(reportedAfter(upload, WRITES_TO_PRIVATE_FILES)).toBe("upload");
  });

  it("and the functions ask for the actor, because auth.uid() is the id of the login", () => {
    expect(runSqlLocally(USES_OF_THE_LOGIN_ID)).toBe("");
    const mistake = `create policy by_login on public.profiles for select using (id = auth.uid());
      create function private.by_login() returns uuid language sql set search_path = ''
        as 'select auth.uid()'`;
    expect(reportedAfter(mistake, USES_OF_THE_LOGIN_ID)).toBe("by_login\nby_login");
  });
});
