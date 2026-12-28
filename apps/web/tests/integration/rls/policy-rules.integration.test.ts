import { describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const HEARD_TOPICS = ["Profile topic owner only", "Public topic everyone"];

const LEAKY_STORAGE_POLICIES = `
  select policyname from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and not (cmd = 'SELECT' and qual = '(bucket_id = ''app-assets''::text)')
    and (
      roles <> '{authenticated}'
      or exists (
        select from unnest(array[qual, with_check]) as rule
        where not case
          when rule ~ '''app-assets''' then rule ~ '^\\(\\(bucket_id = ''app-assets''::text\\) AND \\( SELECT (public\\.)?is_admin\\(\\) AS is_admin\\)\\)$'
          else rule ~ 'is_active_user\\(\\)'
            and regexp_replace(rule, ' OR \\( SELECT (public\\.)?is_admin\\(\\) AS is_admin\\)', '') !~ ' OR '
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
  where pronamespace = 'public'::regnamespace and prosrc ~* 'auth\\.uid\\s*\\('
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

  it("let only an active user into their own folder, and only admins change the app assets", () => {
    expect(runSqlLocally(LEAKY_STORAGE_POLICIES)).toBe("");
  });

  it.each([
    "for all to authenticated using (bucket_id = 'files' and public.is_active_user())",
    "for select using (bucket_id in ('app-assets', 'files'))",
    "for select to authenticated using (public.is_active_user() and (storage.foldername(name))[1] is not null)",
    "for all to authenticated using (bucket_id <> 'app-assets' or (select public.is_admin()))",
    "for select to authenticated using (public.is_active_user() and ((storage.foldername(name))[1] = (select public.get_my_actor_id())::text or bucket_id = 'files'))",
    "for select to authenticated using (bucket_id = 'avatars')",
    "for select to authenticated using (bucket_id = 'files' and (storage.foldername(name))[1] = (select public.get_my_actor_id())::text)",
  ])("would report a storage policy that leaks files: %s", (rule) => {
    const leak = `create policy leak on storage.objects ${rule}`;
    expect(reportedAfter(leak, LEAKY_STORAGE_POLICIES)).toBe("leak");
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
      create function public.by_login() returns uuid language sql set search_path = ''
        as 'select auth.uid()'`;
    expect(reportedAfter(mistake, USES_OF_THE_LOGIN_ID)).toBe("by_login\nby_login");
  });
});
