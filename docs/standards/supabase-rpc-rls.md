# Supabase RPC / RLS

Canonical home for: RPC-first patterns, RLS policy rules, response envelopes,
realtime auth-event contract, session/proxy.ts pattern, `getUser` vs `getClaims`,
and type-safe codegen.

Cross-refs: [database.md](database.md) DDL/function-security/search_path;
[observability-logging.md](observability-logging.md) error taxonomy/code prefixes;
[backend-layers.md](backend-layers.md) RPC vs Edge vs Route Handler decision.

---

## 1. RPC-First Data Access

| Context                | Method           | Why                              |
| ---------------------- | ---------------- | -------------------------------- |
| Public catalog, search | `supabase.rpc()` | Encapsulates logic, hides schema |
| User purchases, cart   | `supabase.rpc()` | Server validates ownership       |
| Any write              | `supabase.rpc()` | Clients have no write grants     |
| Realtime subscriptions | `LiveUpdates`    | See section 6                    |

```ts
// ✅ RPC for public/user-facing data
const { data, error } = await supabase.rpc("get_published_products", {
  p_search: search,
  p_page: page,
  p_page_size: pageSize,
});

// ❌ Direct table for public data, exposes schema, leaks column names
const { data } = await supabase.from("products").select("*, categories(*)");
```

**Naming:** `verb_noun` functions, `p_` params. Default `SECURITY INVOKER`; use
`SECURITY DEFINER` only when deliberately bypassing RLS.

**Exceptions:** `supabase.storage.from()` for avatars, `app-assets` and signed uploads (no RPC equivalent), and
reading your own rows with `supabase.from()` when there are no joins, such as `user_files`. Server code that uses the
service role may also read one row by key, after its own access check.

A function that writes for a signed-in user rejects a deactivated one, whose token may not have expired yet.
Call `require_active_user()` first, which returns the user id. A function that needs a role reads it from
`is_admin()`, or from `my_memberships()` for an organization; both already refuse a deactivated user.

---

## 2. RLS Policy Rules

### One policy per operation

Multiple policies for the same operation are OR-ed (security risk).

```sql
-- ❌ BAD: two SELECT policies OR-ed; each branch passes independently
CREATE POLICY "authors_see_own" ON posts FOR SELECT USING (author_id = (SELECT public.get_my_actor_id()));
CREATE POLICY "users_see_published" ON posts FOR SELECT USING (status = 'published');

-- ✅ GOOD: one combined policy
CREATE POLICY "post_select" ON posts FOR SELECT USING (
  author_id = (SELECT public.get_my_actor_id())
  OR (status = 'published' AND deleted_at IS NULL)
);
```

### Resolve the app actor once per statement

```sql
-- ❌ SLOW: public.get_my_actor_id() called once per row
USING (user_id = public.get_my_actor_id())
-- ✅ FAST: resolved once per statement
USING (user_id = (SELECT public.get_my_actor_id()))
```

Keep provider subjects out of business policies. The actor comes from the verified session and current login binding. Keep role and membership decisions in their existing Postgres helpers.

Index every RLS column. Composite for membership: `(user_id, account_id)`.
Partial for soft-delete: `WHERE deleted_at IS NULL`.

### INSERT/UPDATE parity (inviolable)

Clients have no write policies in this template (ADR-0140). If a fork adds one, this applies.

Business logic on `UPDATE` MUST be mirrored on `INSERT`. Missing parity = privilege
escalation: a user who loses access can INSERT rows with escalated values that UPDATE
later refuses to change.

```sql
-- ❌ BAD: UPDATE locks app_role; INSERT has no policy (implicit deny is fragile)
CREATE POLICY profiles_update ON profiles FOR UPDATE TO authenticated
  USING (id = (SELECT public.get_my_actor_id()))
  WITH CHECK (id = (SELECT public.get_my_actor_id()) AND app_role = (SELECT app_role FROM profiles WHERE id = (SELECT public.get_my_actor_id())));

-- ✅ GOOD: explicit INSERT block documents the intent
CREATE POLICY profiles_insert ON profiles FOR INSERT WITH CHECK (false);
COMMENT ON POLICY profiles_insert ON profiles IS
  'Explicit block: profiles created only by auto_create_profile() trigger.';
```

Parity verification SQL (run after every policy migration; expected: 0 rows):

```sql
SELECT t.relname, COUNT(*) FILTER (WHERE p.cmd='UPDATE') upd,
       COUNT(*) FILTER (WHERE p.cmd='INSERT') ins
FROM pg_class t JOIN pg_policy p ON p.polrelid=t.oid
WHERE t.relkind='r' AND t.relnamespace='public'::regnamespace
GROUP BY t.relname
HAVING COUNT(*) FILTER (WHERE p.cmd='UPDATE')>0
   AND COUNT(*) FILTER (WHERE p.cmd='INSERT')=0;
```

### FORCE ROW LEVEL SECURITY on every table

```sql
-- ✅ the owner of the table must also pass the policies. Superusers and roles with BYPASSRLS,
-- such as service_role, still skip them
ALTER TABLE public.system_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_logs FORCE ROW LEVEL SECURITY;
```

### NULL / three-valued logic

`NULL = anything` is `NULL` (deny). Leaks through `OR`, negation, `WITH CHECK`.
Default lifecycle/permission columns `NOT NULL`. Use `COALESCE(nullable_flag, false)`.

### Helper functions over complex policies

A policy asks one `SECURITY DEFINER` function who the caller is, and never repeats the lookup. A policy about an organization uses `my_memberships()`; do not write a second one, because it would miss what it already checks, such as a deactivated person.

`search_path` requirements for all functions: see [database.md](database.md).

### Project baseline

- Admin checks in policies use the `SECURITY DEFINER` helper `is_admin()`. A table that belongs to an organization has an `organization_id` column, and its read policy is `organization_id IN (SELECT organization_id FROM public.my_memberships())`. That function is the only place that decides (ADR-0143), and in this form it runs once per query, not once per row. A test fails when a policy does not use it. It reads `organization_members` without going through its own policy, which would recurse.
- A function about an organization receives its id. To write, it starts with `lock_organization_as_member()`, which locks the organization and then returns the caller's current role, so a person removed a moment before is refused. To read, it asks `is_org_admin()` or `my_memberships()`. One that also receives a record id filters by that id **and** by `organization_id`.
- Roles change only through `update_member_role()` and `update_user_app_role()`. `protect_profile_fields()` rejects a direct update of `app_role` from any role except `service_role`; clients have no write grant on `organization_members`.
- SELECT policies filter soft-deleted rows themselves, so no caller can forget to.
- A `user_files` row points only at `files` or `temp`, inside its owner's folder. A trigger enforces it, because a `CHECK ... NOT VALID` also runs on every later update of an old row and would block the deletion of its user.
- Nobody inserts into `profiles`: the signup trigger creates the row.
- A user reads only their own `profiles` row. Other members come from `get_organization_members()`, which returns only the columns a colleague may see.
- `update_member_role()` and `remove_organization_member()` lock the organization row before they look for another active owner, so two owners who go at once cannot leave it without one. They refuse with `ORG01`, even when the owner is alone. The `keep_organization_owner` triggers do the same in each of the person's organizations, locked in id order, when an owner is deleted or deactivated, and refuse while other active members remain. A member who is not an owner cannot be reactivated either until the organization has an active owner. For a deletion, deactivated members count too, because one could be reactivated, but a deactivated owner is not enough: two could each need the other back first. To close an organization, delete its members first. Whatever changes an owner locks the organization before the profile, or two calls can deadlock. Retiring a Supabase login keeps the profile and memberships. An owner without an active login cannot count as the other active owner. If a login retirement leaves an organization without a usable owner, recover the authorized owner binding before changing its memberships.
- `anon` gets EXECUTE only on functions a visitor needs. Supabase grants it by default on new functions, so revoke it. An `anon` grant on a logging function lets anyone fill the tables or write false audit entries.

### Accepted risks

Known, and left as they are on purpose. Look at them again when the condition changes.

- **Avatars are public.** The `avatars` bucket serves `{user_id}/{uuid}.webp` to anyone who has the URL, so pages need no signed URLs. Make it private before you store identity documents, medical images or anything sensitive in it.
- **Image content is checked only in the browser**, by its first bytes. The bucket checks the declared type and the size. Repeat the check on the server if other people download the files.
- **A secret key sits in the Vault**, and in the `pg_net` queue until the daily storage cleanup is sent, so that job can call an Edge Function. Only roles that connect straight to the database read either one.
- **The CSP allows `'unsafe-inline'` scripts.** Next.js needs it to hydrate until the app uses nonces. Until then `sanitizeHtml()` is what protects raw HTML: never render user HTML without it.
- **The captcha is off until you give it keys.** Until then the rate limits in `[auth.rate_limit]` are the only brake. Turn on Turnstile when you handle payments, pass 10,000 monthly users or see password guessing in the logs. From then on Supabase Auth refuses a password sign-in, a magic link, a sign-up, a resend and a password reset without a token, so a new caller of those in the browser goes through `useHumanCheck()`. OAuth, the redemption of a code or link, and a call with the secret key need none.
- **Local sessions are long** (24 hours, 8 of inactivity) and signup needs no email confirmation. Production values: `docs/fork-guide.md`.

---

## 3. Response Envelopes (canonical SSoT)

```ts
{ data: {...}, error: null }                          // success
{ data: null, error: {code:"VAL_001", message:"…"} } // error (Edge/HTTP only; RPC throws)
```

Keep published error codes stable. Distinguish HTTP status, RPC SQLSTATE and the business outcome a caller handles. Give new business outcomes self-describing `snake_case` codes and map display text separately.

### Offset pagination (admin tables, `?page=`)

Flat sibling keys, no nested `pagination` object:

```json
{"data":[…],"total":142,"page":2,"page_size":20,"total_pages":8}
```

`total_pages = ceil(total/page_size)`; use `1` when `total` is 0.
`total` = filtered count (entire result set, not just this page).
A page past the end returns the last page, and `page` says which one: count first, then clamp the offset
(`get_admin_users`). A count taken from the returned rows is 0 there.

### Cursor pagination (feeds, large streams)

```json
{"data":[…],"has_more":true,"next_cursor":"ZXlK…","prev_cursor":null}
```

Omit `total`/`page`/`total_pages` unless you accept `COUNT` cost and document it.

### Batch operations

```ts
// HTTP 200 even if some items failed (the request succeeded; individual items did not)
{data:{succeeded:[{id,status}],failed:[{id,error:{code,message}}]},error:null}
```

**Rules:**

- Supabase RPC: no `{data,error}` wrapper, applies to Edge Functions and HTTP handlers only.
- Frontend: check `error` first, then read `data`. Map `total`->`totalCount` etc. in hooks.
- No nested `pagination` object for new RPCs; prefer `data` as the list key.

### HTTP status codes

| Code | When             |
| ---- | ---------------- |
| 200  | Success          | 201 | Created           | 204 | No content (delete)                  |
| 400  | Validation error | 401 | Not authenticated | 403 | Not authorized                       |
| 404  | Not found        | 409 | Conflict          | 429 | Rate limited (include `Retry-After`) | 500 | Server error |

---

## 4. getUser() vs getClaims() (canonical SSoT)

`getClaims()` reads the JWT locally, no network call. Cannot detect banned,
soft-deleted, deactivated, or session-revoked users until token expires (up to 1h).

| Situation                                 | Use                                              |
| ----------------------------------------- | ------------------------------------------------ |
| `proxy.ts` (every request)                | `getClaims()`, performance                       |
| Server Component, read-only               | `getClaims()`, sufficient for display gating     |
| Server Action with mutation               | `getUser()`, catches banned/deleted in real time |
| Role change, admin op, destructive action | `getUser()`, freshness required                  |

```ts
// ❌ WRONG for mutations: banned user can still write for up to 1h
const { data } = await supabase.auth.getClaims();

// ✅ CORRECT for mutations: validates with Supabase Auth server
const {
  data: { user },
} = await supabase.auth.getUser();
if (!user) return { error: "Unauthorized" };

// ✅ CORRECT in proxy.ts
const { data } = await supabase.auth.getClaims();
if (!data?.claims && !isPublicRoute(pathname)) redirect("/login");
```

---

## 5. Session / proxy.ts Pattern

`proxy.ts` (root) replaces `middleware.ts`. One new client per request, never global.

**Critical rules:**

- No code between `createServerClient(...)` and `getClaims()`, causes random logouts
- Return `supabaseResponse` as-is; copy its cookies before creating any new response
- The session cookie is `Secure` everywhere except on http localhost (`sessionCookieOptions` in `@repo/db`), and it cannot be `HttpOnly`, because the browser client reads the session from it ([Supabase docs](https://supabase.com/docs/guides/auth/server-side/advanced-guide))
- Never `getUser()` in `proxy.ts` (network call on every request)
- Never wait for the database in `proxy.ts`: it runs on every request. Its one call, `touch_user_activity`, is not awaited. A check that needs the database, such as a deactivated user, runs in the server guards

### PUBLIC_ROUTES vs PUBLIC_FILES

The lists live in `apps/web/lib/auth/routes.ts`; do not copy them here.

- `PUBLIC_FILES`: exact match, for file-convention outputs such as `/robots.txt`. Checked first. If an entry is
  missing, the file answers 307 to `/login` and crawlers lose it.
- `PUBLIC_AUTH_ROUTES`: exact match, for auth pages.
- `PUBLIC_ROUTES`: prefix match, so every child path also becomes public.
- API routes skip the redirect (`isApiRoute`): each one answers 401 JSON by itself, or is marked public with
  its reason in `apps/web/tests/unit/auth/route-handler-access.test.ts`, which fails on an unmarked one.

Route groups: auth pages in `apps/web/app/(auth)/` (URLs at root: `/login`, not `/auth/login`).
Protected routes in `apps/web/app/(app)/` (prefix `/portal/` and `/admin/`).
There is no `/protected` route in this project.

`apps/web/lib/auth/routes.ts` imports nothing server-only, because client components read it. When a client file needs a constant from a server module, move the constant to its own module, and run `pnpm build`: `pnpm dev` does not catch the mistake.

`proxy.ts` is not the security boundary: it redirects early for the user's sake. Every protected page and action checks the user again, and RLS decides on the data.

A signed-in person who opens `/login` goes to their destination. The proxy decides it with the token alone, so a page guard that refuses a live session must send it to `/login` with a `reason`; without one the two redirects loop. When the profile cannot be read, the guard refuses the page with an error and Retry, not with a login.

Redirect targets from the URL go through `validateRedirectUrl()` (`apps/web/lib/auth/redirect.ts`), in every form and route. It is the only validator: it accepts relative paths, parses them instead of matching a blocklist that encoding can bypass, and returns a safe default otherwise. It rejects the pages that ask for credentials again, such as `/login`, because they would loop. The parameter is `return-url`. An expired session keeps it; a deliberate logout does not, because on a shared device the path can reveal what the previous person was doing.

Logging out ends only the session of that browser: pass `{ scope: "local" }` to `signOut()`, whose default ends the sessions of the person on every device. The `local` scope still revokes that session on the server.

Recognize Supabase auth errors with `isAuthError()`, never with `"status" in err`, which matches any HTTP error.

### Role claim

The token carries `app_role` (ADR-0129). The name matters: `role` is reserved and using it breaks RLS. When the profile changes the browser refreshes the token; offline it can lag up to an hour. If the hook function loses its grants, every login fails.

### Email links

- Only `/callback` and `/confirm` create the session from an email link, so `emailRedirectTo` points to one of them, never to the final page.
- Opening `/confirm` never spends the one-time code, because mail scanners open links. The page shows a button, and the browser calls `verifyOtp`, so Supabase Auth counts attempts by the address of each visitor and nobody can use up the limit of everyone. The browser then goes to the validated destination with a full page load, so its Supabase client and realtime socket start with the new session. PostHog stays off on that page, because the address holds the unused code.
- The update-password page reads the recovery signal from the URL on the server, because the browser client removes it. Without the signal the form stays locked, so a normal session cannot use it.
- A sign-up has no link: the email carries a six-digit code, typed in the tab that holds the password (ADR-0145). The code is ours: `redeem_sign_up_code` counts its tries and answers with a status, because an error would undo the count (ADR-0146). The browser reaches it through the Edge Function `redeem-sign-up-code`: a caller of the REST API can make its own request fail after the function ran, with a filter or a cast, and that undoes everything the function wrote. So a function that counts tries is never granted to `anon` or `authenticated`. `/confirm` refuses sign-up links.
- An invite link says nothing about consent. While both legal pages are published, `/confirm` shows the current terms for it, says that continuing accepts them, and sends the versions it showed to `recordConsent`. Only then `record_consent`, which only `service_role` can execute, records them; it refuses a version that is not the one published now (ADR-0141). If the terms change while the page is open, the page refreshes, says that they changed and submits the new versions. A click that arrives before that refresh records nothing and raises an alert. `/callback` ignores versions in the address.
- `/sign-up` asks the server (`checkShownTerms`) if the versions it showed are still the published ones before it creates the account. If they are not, or the check fails, it creates no account. The answer only stops the form: `record_consent` compares again, so terms published between the check and the end of the sign-up, code included, still leave a new account without consent and raise the alert.

### Consent of an OAuth sign-in

The buttons on `/login` and `/sign-up` show that continuing accepts the terms, and the click keeps the versions it showed in the cookie `shown-terms`: ten minutes, `SameSite=Lax`, only for `/callback`. `/callback` always clears it and uses it only when the `amr` claim of the new session says `oauth`, so an email link cannot spend it. It records what the person had not accepted yet. Without the cookie, or with an old version, it records nothing, and raises an alert only if the person has no consent for the published versions, or if a page was unpublished after the click. The versions never travel in the address, because anybody can write one.

---

## 6. Realtime Channels Mechanism

Why it works this way: ADR-0151. How to prove that a screen is live: [testing-tooling.md](testing-tooling.md).

### Auth-event contract (SSoT)

`subscribeToBroadcast` (`packages/hooks/src/subscribe-to-broadcast.ts`) is the only code that opens a channel. Only `LiveUpdates` calls it, for the topic `public` and for the personal topic of the signed-in person. It takes a channel name, or a function that builds the name from the user id. Neither it nor the read map leaves `@repo/hooks`.

A channel is ready when the server confirms it with a `system` event, not when the join succeeds: a joined channel can still miss notices. All waits are in `packages/hooks/src/live/recovery-timing.ts`.

| What happens                             | Action                                                                                                                                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TOKEN_REFRESHED`, `SIGNED_IN`           | Keep the open channel: Supabase sends it the new token and uses it to rejoin. Open one if none is open, or if the user id changed the name. `SIGNED_IN` also fires each time the tab regains focus            |
| `SIGNED_OUT`                             | Close the channel. One with a fixed name opens again as a visitor and refetches when it joins. If the policies refuse the visitor, or the name comes from the user id, it stays closed until the next sign-in |
| The server confirms the channel          | Refetch once. After a reconnect, wait a random time of up to 5 seconds first, so all the screens do not read together                                                                                         |
| No confirmation in 5 seconds             | Refetch once and plan a new opening. Keep the old channel until then: a late confirmation cancels the plan                                                                                                    |
| `CLOSED` by the server, or a busy server | Plan a new opening after 1 second, then double the wait up to 60 seconds. After 60 seconds ready it starts again at 1 second                                                                                  |
| The connection drops                     | Supabase rejoins by itself. The rules above apply to the new join                                                                                                                                             |
| The server refuses the token             | Do not try again until there is a different token                                                                                                                                                             |

A notice names a table. `LiveUpdates` groups the notices of 250 ms and reads again each mounted query that uses those tables. A query that is still reading finishes first and then reads again, so it cannot keep data from before the change. If a notice is lost, each query also reads again on its own interval, 5 minutes unless the read map says another, only while the tab is visible.

The `onAuthStateChange` callback stays synchronous: awaiting a Supabase call inside it can deadlock the client.

A query needs no code to stay current: build it with `liveQueryOptions` (`data-fetching.md`). A server page reads with `readForServerPage`, which accepts only public settings and the legal page. `LiveUpdates` refreshes the server parts of the visible page:

- one second after a notice about a table of those reads, because the notice leaves before the action clears the cache;
- after the first connection, a reconnect and the return to the tab;
- every 5 minutes.

A hidden or offline tab does not refresh: it does so when it returns. A refresh that fails replaces the page and unsaved text is lost, so `LiveUpdates` checks two things before each one. If a check fails it skips this refresh, and the next one tries again:

1. The server answers `/favicon.ico`, which needs no session and renders no page, from the build of this page. With another build Next would load the whole page again.
2. Supabase answers the browser: `get_my_profile`, which the guards also read, or the public settings for a visitor. When it answers that the session ended, the page does refresh, and the guard sends the person to log in.

### Known limits

- Supabase does not guarantee delivery. A lost notice corrects itself at the next timed read, and in a legal page within about 10 minutes, because it also has a server cache.
- One notice goes to each person. A change to a Profile with 100 connected colleagues is about 200 messages, and the Free plan of Supabase allows 100 per second.
- A change that was already saving when a person was removed can still send them one notice, with a table name and nothing else.
- A Deactivated User cannot join their personal topic. Only a channel that was already open hears that they were deactivated.
- A statement that inserts some rows and updates others can send two notices to one person. Emptying a table without deleting its rows sends none.
- An error while sending never cancels a save, but a statement timeout does, because Postgres does not let a function catch it.
- After a new release, a tab opened before it does not refresh its server parts (the app name and other public settings, and the legal pages) until the person goes to another page or reloads. Its queries stay current.
- The checks before a refresh leave two cases that still lose unsaved text: a failure between the check and the refresh, and one that only the server sees, such as its own connection to Supabase or another read of that page.
- Hosted Realtime, and many people who reconnect together, are not measured.

### RSC boundary: two-primitive system

Mutable data NEVER travels as a static RSC prop into a client component (freezes at
request time while realtime updates the hook cache).

```
Server component fetches a mutable entity, who renders it?
├── Client component (sidebar, header, interactive surface)
│   └── Mechanism A "Live Query" (DEFAULT): client reads canonical entity hook (realtime
│       included). RSC seeds cache via HydrationBoundary + same queryOptions factory.
│       Exemplar: NavUser (apps/web/app/(app)/layout.tsx + components/nav-user.tsx)
└── RSC-pure surface (legal pages, marketing navbar, root <title>)
    └── Mechanism B "Live Refresh": read with readForServerPage; LiveUpdates refreshes the page.
        Use updateTag() NOT revalidateTag() in mutating server action
        (revalidateTag is stale-while-revalidate; silent no-op).
        Exemplar: legal (apps/web/lib/legal/get-legal-page.ts)
```

Never both mechanisms for the same UI.

A refresh also needs the browser to ask the server. Next sends a static page with `stale-while-revalidate`, and Chrome then answers each refresh from its own cache, one version late. `next.config.ts` sends `private, no-cache` for the static pages that show live data, so the browser asks each time and the server cache still works. Add a new static page with live data to that list (`next build` marks it `○`), never a dynamic one: this header would replace the `no-store` that Next sends for a private page.

### Who hears about a change

`announce_change()` sends the event `table_changed` with only `{"table": "<name>", "id": "<random>"}` to `user:<id>:profile` of each person, and to `public` for what a visitor can see. No other function sends: `change-notices.integration.test.ts` fails if one does.

When a screen starts reading a table, `viewers.integration.test.ts` and `change-notices.integration.test.ts` fail until it has:

1. `who_hears_about_<table>(p_changed public.<table>[])`: everyone a screen shows those rows to, or whose access depends on them. It receives the rows before and after the change. Return only active people. Do not list columns: a new column must announce too.
2. The triggers `announce_insert`, `announce_update` and `announce_delete`, for each statement, with the transition tables named `before_change` and `after_change`. When a backfill of one column must stay silent, name that column as the argument of `announce_change` in `announce_update`: a row where it changed is left out, so let a guard refuse any other change together with it.
3. The revokes from `PUBLIC`, `anon` and `authenticated`, and its line in `scripts/verify-post-squash-hardening.sql`.
4. Cases in `apps/web/tests/utils/viewers/cases.ts`: insert, update and delete, one that changes each read, and each change that ends or returns access.

Copy the newest migration that creates a `who_hears_about_*` function. An error in that function never cancels the save: it goes to `system_logs`, with the source `trigger.announce_change`.

The `supabase_realtime` publication has no tables on purpose: all realtime here is broadcast on private topics, sent by triggers. A `postgres_changes` subscription therefore receives nothing and reports no error.

---

## 7. Type Generation + Type-Safe RPC (canonical SSoT)

Without codegen, `supabase.rpc()` returns `any`. Canonical output path:
`packages/types/src/database.types.ts`.

```bash
pnpm supabase:gen:types          # local (default target); also refreshes supabase/functions/_shared/database.types.ts and the read map

npx supabase gen types typescript --remote="$SUPABASE_PROJECT_REF" \
  > packages/types/src/database.types.ts   # remote (always name the project)
```

The script uses the CLI version pinned in `.github/workflows/web-ci.yml`, whatever version is installed, and CI fails when either copy or the read map differs from the migrations. Regenerate after every migration and commit the generated files with it.
Never edit a generated file manually.

**The read map** (`packages/hooks/src/reads/read-map.generated.ts`) says which tables each function that clients can call reads, found in the database catalog. Nobody declares it. A function that writes is a write, even when it returns data. A read that returns a boolean or an id, or that a policy uses, only decides access: it needs a gate entry in `packages/hooks/src/reads/exceptions.ts`, with the owner's approval. A screen reads rows or JSON. A read that uses a table that sends no notice needs an input entry there, with the interval of its timed refetch. A project hook asks the owner before an agent edits that file or `authorization-callers.ts` beside it, the list of files that may call a read to decide access.

```ts
import type { Database } from "@repo/types";
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}

// Derive row types, never write manual interfaces for DB tables
type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type NewProfile = Database["public"]["Tables"]["profiles"]["Insert"];
```

### DTO transformation at the hook boundary

```ts
// ❌ BAD: raw DB columns leak to UI (created_at, deleted_at, seller_id...)
// ✅ GOOD: transform in the query factory, never in UI components
export function productsQueryOptions(client: ParetoClient) {
  return liveQueryOptions(client, {
    read: "get_products",
    queryKey: productKeys.list(),
    toData: (rows) => rows.map(toProductDTO),
  });
}
```

---

## Anti-patterns (consolidated)

| Anti-pattern                                         | Fix                                                    |
| ---------------------------------------------------- | ------------------------------------------------------ |
| Multiple SELECT policies on same table               | Merge into one combined `USING`                        |
| `FOR ALL` policy                                     | Explicit SELECT/INSERT/UPDATE/DELETE                   |
| No index on RLS columns                              | Add index; composite for membership                    |
| `public.get_my_actor_id()` per-row (no subquery)     | `(SELECT public.get_my_actor_id())` per-statement      |
| UPDATE has business logic, INSERT missing            | Explicit `FOR INSERT WITH CHECK (false)`               |
| `getClaims()` in a mutation or Server Action         | Switch to `getUser()`                                  |
| Global Supabase client on server                     | New client per request                                 |
| Static RSC prop for mutable data to client component | Mechanism A or B                                       |
| `setInterval` / `refetchInterval` polling            | `liveQueryOptions`, which sets the interval            |
| `supabase.channel()` in a component or hook          | `liveQueryOptions` for a query; `LiveUpdates` listens  |
| `gen types` output to `src/types/`                   | Correct target: `packages/types/src/database.types.ts` |
