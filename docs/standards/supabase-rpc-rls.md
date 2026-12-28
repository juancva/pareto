# Supabase RPC / RLS

Functions, policies, response shapes, sessions and realtime. Tables, function security and grants are in [database.md](database.md). Which layer to pick is in [backend-layers.md](backend-layers.md).

## 1. Data access goes through functions

Every write from a client and every read that a screen shows is a `supabase.rpc()`. It checks who asks and does not expose the schema. `supabase.storage.from()` is the exception, for avatars, `app-assets` and signed uploads.

Server code that uses the service role may also read one row by key to decide access, after its own access check. The owner approves the file and the table in `packages/hooks/src/reads/authorization-callers.ts`, and lint rejects any other table read in `apps/` and `packages/`.

**A function that writes for a signed-in user** starts with `require_active_user()`, which returns the user id and rejects a deactivated one. A function that needs a role asks `is_admin()`, or `my_memberships()` for an organization; both already refuse a deactivated user.

**A function about an organization** receives its id. To write, it starts with `lock_organization_as_member()`, which locks the organization and then returns the caller's current role, so a person removed a moment before is refused. Only for those who manage the organization, it starts with `lock_organization_as_manager()`. Which roles a role may give, change, remove or invite is written once, in `org_roles_managed_by()`, and once for the screens, in `apps/web/lib/organizations/org-roles.ts`; `org-role-management.integration.test.ts` fails when they differ. To read, it asks `is_org_admin()` or `my_memberships()`. One that also receives a record id filters by that id and by `organization_id`.

**An audit row** names the fields that changed, not their values, when the values are personal data such as a name or a photo, because audit rows are never deleted. It keeps the value of a role or a status. Copy `admin_update_user_profile`. Which functions write one: [backend-layers.md](backend-layers.md), "Mutation routing and audit".

**A function that counts tries** is never granted to `anon` or `authenticated`; an Edge Function calls it. A caller of the REST API can make its own request fail after the function ran, with a filter or a cast, and that undoes the count. For the same reason it answers with a status and not with an error. Copy `redeem_sign_up_code`.

## 2. RLS policy rules

- **One policy for each operation**, never `FOR ALL`. Postgres joins two policies for the same operation with `OR`, so each one opens the table alone. Look at the existing ones first: `SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE tablename = '<table>'`.
- **Few and simple policies.** One that is too strict fails in silence: HTTP 200 and 0 rows. Test a user who may and one who may not: [testing-tooling.md](testing-tooling.md), "RLS and RPC tests".
- **Wrap the actor in a `SELECT`:** `user_id = (SELECT public.get_my_actor_id())` runs once for each statement, and without the `SELECT` once for each row. Never use `auth.uid()`: it is the id of the login, not of the Profile, and `scripts/verify-post-squash-hardening.sql` rejects it.
- **Ask a helper function**, such as `is_admin()`, and never repeat its lookup in a policy.
- **Filter soft-deleted rows in the `SELECT` policy**, so no caller can forget it.
- **`NULL = anything` is `NULL`**, which denies, but it leaks through `OR` and negation. Make state and permission columns `NOT NULL`, or use `COALESCE(flag, false)`.
- **Clients have no write policies here.** If a fork adds one, each condition on `UPDATE` is also on `INSERT`, and the reverse. Without that parity, a user who lost access inserts the values that `UPDATE` refuses.
- **Two policies that differ on purpose** say why in the database, with `COMMENT ON POLICY`, and a test proves the difference.

### Organizations

- A table that belongs to an organization has an `organization_id` column, and its read policy is `organization_id IN (SELECT organization_id FROM public.my_memberships())`. In this form it runs once for each query. `organization-tables.integration.test.ts` fails when a policy does not use it.
- `my_memberships()` is the only place that decides access, and it asks the database every time. Never decide with an organization in the token: two tabs would share it, and a removed role would last until the token renews. Do not write a second function, because it would miss what this one checks, such as a deactivated person.
- Whatever changes an owner locks the organization before the profile, or two calls can deadlock. `update_member_role()` and `remove_organization_member()` lock it before they look for another active owner, so two owners who go at once cannot leave it without one. They refuse with `ORG01`, even when the owner is alone.
- The `keep_organization_owner` triggers do the same in each organization of the person, locked in id order, when an owner is deleted or deactivated, and refuse while other active members remain. A member who is not an owner cannot be reactivated either until the organization has an active owner.
- For a deletion, deactivated members count too, because one could be reactivated, but a deactivated owner is not enough: two could each need the other back first. To close an organization, delete its members first.
- Retiring a Supabase login keeps the profile and the memberships, but an owner without an active login does not count as the other active owner. If a retirement leaves an organization without a usable owner, recover the login of the authorized owner before you change its memberships.

### Profiles and files

- Nobody inserts into `profiles`: the signup trigger creates the row. A user reads only their own row. Other members come from `get_organization_members()`, which returns only the columns a colleague may see.
- Roles change only through `update_member_role()` and `update_user_app_role()`.
- Nothing is stored in the `files` bucket without a `user_files` row, or the daily cleanup job deletes it after a day. A trigger keeps that row inside the folder of its owner. It is not a `CHECK ... NOT VALID`, because that also runs on every later update of an old row and would block the deletion of its user.
- A folder in `avatars` is the id of its user. The same job deletes, after a day, each photo in such a folder that is not the current one of that user.

### Accepted risks

Known, and left as they are on purpose. Look at them again when the condition changes.

- **Avatars are public.** The `avatars` bucket serves `{user_id}/{uuid}.webp` to anyone who has the URL, so pages need no signed URLs. Never store identity documents, medical images or anything sensitive in it.
- **Image content is checked only in the browser**, by its first bytes. The bucket checks the declared type and the size. Repeat the check on the server if other people download the files.
- **A secret key sits in the Vault**, and in the `pg_net` queue until the daily storage cleanup is sent, so that job can call an Edge Function. Only roles that connect straight to the database read either one.
- **The CSP allows `'unsafe-inline'` scripts.** Next.js needs it to hydrate until the app uses nonces. Until then `sanitizeHtml()` is what protects raw HTML: never render user HTML without it.
- **The captcha is off until you give it keys**, and the rate limits in `[auth.rate_limit]` are the only brake. Turn on Turnstile when you handle payments, pass 10,000 monthly users or see password guessing in the logs. From then on Supabase Auth refuses a password sign-in, a magic link, a sign-up, a resend and a password reset without a token, so a new caller of those in the browser goes through `useHumanCheck()`. OAuth, the redemption of a code or link, and a call with the secret key need none.
- **Local sessions are long** and signup needs no email confirmation. Production values: [fork guide](../fork-guide.md#production).

## 3. Response shapes

An RPC returns its data with no wrapper and raises an error to refuse. Only Edge Functions and HTTP handlers use the wrapper, with an HTTP status:

```ts
{ data: {...}, error: null }
{ data: null, error: { code: "VAL_001", message: "..." } }
```

Keep published error codes stable, and give a new business outcome a `snake_case` code that describes itself. The text a person reads is mapped apart: [observability-logging.md](observability-logging.md).

**Offset pages** (admin tables): flat keys, never a nested `pagination` object.

```json
{ "data": [], "total": 142, "page": 2, "page_size": 20, "total_pages": 8 }
```

`total` counts every row that matches the filters. `total_pages` is 1 when `total` is 0. A page past the end returns the last one, and `page` says which: count first, then clamp the offset, because a count taken from the returned rows is 0 there. Copy `get_admin_users`.

**Cursor pages** (feeds): add `total_count` only if you accept the cost of counting.

```json
{ "data": [], "has_more": true, "next_cursor": "ZXlK..." }
```

**Batches over HTTP** answer 200 even if some items failed: `{ data: { succeeded: [{ id, status }], failed: [{ id, error }] }, error: null }`.

## 4. getUser() or getClaims()

`getClaims()` trusts the token, so for up to an hour it does not see that the person was banned, deactivated or signed out. `getUser()` asks Supabase Auth.

| Where                        | Use                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `proxy.ts`, and what to show | `getClaims()`                                                                                           |
| Protected page               | `requireActiveUser()` or `requireRole()`, which read the profile from the database                      |
| Server Action                | `withAction` with its `guard`, which calls `getUser()` and, for `active` and `admin`, reads the profile |

Our database functions check the session, the ban and the deactivation by themselves. A call with the service role skips all of that, so the guard before it is the only check.

## 5. Session and proxy.ts

`apps/web/proxy.ts` refreshes the session and redirects early for the user's sake. It is not the security boundary: every protected page and action checks the user again, and RLS decides on the data.

- Create one Supabase client for each request, never a global one.
- No code goes between `createServerClient(...)` and `getClaims()`: it logs people out at random.
- Return `supabaseResponse` as it is, or copy its cookies to the new response.
- Never call `getUser()` or wait for the database there: it runs on every request.
- The session cookie is `Secure` everywhere except on http localhost (`sessionCookieOptions` in `@repo/db`), and it cannot be `HttpOnly`, because the browser client reads the session from it ([Supabase docs](https://supabase.com/docs/guides/auth/server-side/advanced-guide)).

### Public paths

The lists live in `apps/web/lib/auth/routes.ts`:

- `PUBLIC_FILES`, exact match: files such as `/robots.txt`, `/sitemap.xml` or a new one under `/.well-known/`. A file that is missing here answers 307 to `/login`, and crawlers lose it with no error in the logs.
- `PUBLIC_AUTH_ROUTES`, exact match.
- `PUBLIC_ROUTES`, prefix match: every child path also becomes public.

API routes skip the redirect: each one answers 401 by itself, or is marked public with its reason in `apps/web/tests/unit/auth/route-handler-access.test.ts`, which fails on an unmarked one.

`routes.ts` imports nothing server-only, because client components read it. When a client file needs a constant from a server module, move the constant to its own module and run `pnpm build`: `pnpm dev` does not catch the mistake.

### Redirects and logout

- A signed-in person who opens `/login` goes to their destination. The proxy decides it with the token alone, so a guard that refuses a live session must send it to `/login` with a `reason`; without one the two redirects loop. When the profile cannot be read, the guard refuses the page with an error and Retry, not with a login.
- Redirect targets from the URL go through `validateRedirectUrl()` (`apps/web/lib/auth/redirect.ts`), in every form and route. The parameter is `return-url`. An expired session keeps it; a deliberate logout does not, because on a shared device the path can reveal what the previous person was doing.
- Logging out ends only the session of that browser: pass `{ scope: "local" }` to `signOut()`, whose default ends the sessions of the person on every device.
- Recognize Supabase auth errors with `isAuthError()`, never with `"status" in err`, which matches any HTTP error.

### Role claim

The token carries `app_role`, only to choose the destination without waiting for the database. It can be an hour old, so it never grants access: `requireRole` and RLS decide. The name matters: `role` is reserved and using it breaks RLS. If the hook function loses its grants, every login fails.

### Email links and codes

- Only `/callback` and `/confirm` create the session from an email link, so `emailRedirectTo` points to one of them, never to the final page.
- Opening `/confirm` never spends the one-time code, because mail scanners open links. The page shows a button, and the browser calls `verifyOtp`, so Supabase Auth counts attempts by the address of each visitor and nobody can use up the limit of everyone. The browser then goes to the validated destination with a full page load, so its Supabase client and realtime socket start with the new session. PostHog stays off on that page, because the address holds the unused code.
- The update-password page reads the recovery signal from the URL on the server, because the browser client removes it. Without the signal the form stays locked, so a normal session cannot use it.
- A sign-up has no link, because a link can open in a tab that does not know the password. The email carries six digits, typed in the tab that holds it, and `/confirm` refuses sign-up links. The code is ours, because Supabase Auth limits wrong tries by visitor and not by code, so someone with many addresses could guess it. The browser redeems it through the Edge Function `redeem-sign-up-code`.
- Every environment that sends real invitations has `enable_confirmations = true`. Without it Supabase Auth marks each address as confirmed at sign-up, so a stranger could register the invited address first and accept.

### Consent

`record_consent`, which only `service_role` can execute, records the version that the page showed, and refuses one that is not published now.

- **Sign-up:** `checkShownTerms` compares the versions before it creates the account, and creates none when they differ or the check fails. Terms published between that check and the end of the sign-up still leave an account without consent, and raise an alert.
- **Invite link:** it says nothing about consent. While both legal pages are published, `/confirm` shows the current terms, says that continuing accepts them, and sends the versions it showed to `recordConsent`. If the terms change while the page is open, the page refreshes, says so and submits the new versions. A click before that refresh records nothing and raises an alert.
- **OAuth:** the click on `/login` or `/sign-up` keeps the versions it showed in the cookie `shown-terms`: ten minutes, `SameSite=Lax`, only for `/callback`. `/callback` always clears it, and uses it only when the `amr` claim of the new session says `oauth`, so an email link cannot spend it. Without the cookie, or with an old version, it records nothing, and raises an alert only if the person has no consent for the published versions, or if a page was unpublished after the click.
- The versions never travel in the address, because anybody can write one.

## 6. Realtime

The database says which tables each read uses. When a row changes, `announce_change()` tells the people who see it only the name of its table, and `LiveUpdates` reads again each mounted query that uses that table. A query built with `liveQueryOptions` needs no more code ([data-fetching.md](data-fetching.md)). How to prove that a screen is live: [testing-tooling.md](testing-tooling.md).

All realtime here is broadcast on private topics, sent by triggers. The `supabase_realtime` publication has no tables on purpose, so a `postgres_changes` subscription receives nothing and reports no error.

### The channel

`subscribeToBroadcast` (`packages/hooks/src/subscribe-to-broadcast.ts`) is the only code that opens a channel. Only `LiveUpdates` calls it, for the topic `public` and for the personal topic of the signed-in person. Its waits are in `packages/hooks/src/live/recovery-timing.ts`.

- A channel is ready when the server confirms it with a `system` event, not when the join succeeds: a joined channel can still miss notices. It then refetches once, after a random wait of up to 5 seconds on a reconnect, so all the screens do not read together.
- Without a confirmation in 5 seconds it refetches once and plans a new opening. It keeps the old channel until then: a late confirmation cancels the plan.
- On `TOKEN_REFRESHED` and `SIGNED_IN` it keeps the open channel, because Supabase sends it the new token. `SIGNED_IN` also fires each time the tab regains focus.
- On `SIGNED_OUT` it closes. The `public` topic opens again as a visitor, and the personal one waits for the next sign-in.
- When the server refuses the token, it does not try again until there is a different one.
- The `onAuthStateChange` callback stays synchronous: awaiting a Supabase call inside it can deadlock the client.

If a notice is lost, each query also reads again on its own interval, 5 minutes unless the read map says another, only while the tab is visible.

### RSC boundary

Mutable data never travels as a prop from a Server Component to a client component: the prop freezes while the realtime cache moves on. That covers the values of an auth guard too, such as a name, an avatar or a role. Constants and `appName`, which is refreshed with the page, are fine. Use one mechanism for each piece of UI, never both:

- **Live Query, the default.** The client component reads the hook of the entity, and the server seeds its cache with the same factory and `HydrationBoundary`. Copy `apps/web/components/nav-user.tsx`, seeded in `apps/web/app/(app)/layout.tsx`.
- **Live Refresh**, for a page that only the server renders. It reads with `readForServerPage`, and `LiveUpdates` refreshes the page. The action that changes the data calls `updateTag()`: `revalidateTag()` serves the old page to that refresh. Copy `apps/web/lib/legal/get-legal-page.ts`.

`LiveUpdates` refreshes the server parts of the visible page after a notice, after a connection, when the tab returns, and every 5 minutes. A refresh that fails replaces the page and loses unsaved text, so it first checks that the server answers with the build of this page and that Supabase answers the browser. If a check fails it skips that refresh.

Next sends a static page with `stale-while-revalidate`, and Chrome then answers each refresh from its own cache, one version late. `next.config.ts` sends `private, no-cache` for the static pages that show live data. Add a new static page with live data to that list (`next build` marks it `○`), never a dynamic one: this header would replace the `no-store` that Next sends for a private page.

### Who hears about a change

`announce_change()` sends to `user:<id>:profile` of each person, and to `public` for what a visitor can see. There is no topic for an organization, because a former member could keep hearing it for up to an hour. No other function sends.

When a screen starts reading a table, `viewers.integration.test.ts` and `change-notices.integration.test.ts` fail until it has:

1. `who_hears_about_<table>(p_changed public.<table>[])`: everyone a screen shows those rows to, or whose access depends on them. It receives the rows before and after the change. Return only active people. Do not list columns: a new column must announce too.
2. The triggers `announce_insert`, `announce_update` and `announce_delete`, for each statement, with the transition tables named `before_change` and `after_change`.
3. The revokes from `PUBLIC`, `anon` and `authenticated`, and its line in `scripts/verify-post-squash-hardening.sql`. A new topic also needs its policy in the `b_topic_policies` list there, in alphabetical order.
4. Cases in `apps/web/tests/utils/viewers/cases.ts`: insert, update and delete, one that changes each read, and each change that ends or returns access.

Copy the newest migration that creates a `who_hears_about_*` function. An error in that function never cancels the save: it goes to `system_logs`, with the source `trigger.announce_change`.

### Known limits

- Supabase does not guarantee delivery. A lost notice corrects itself at the next timed read, and in a legal page within about 10 minutes, because it also has a server cache.
- One notice goes to each person. A change to a Profile with 100 connected colleagues is about 200 messages, and the Free plan of Supabase allows 100 per second.
- A change that was already saving when a person was removed can still send them one notice, with a table name and nothing else.
- A statement that inserts some rows and updates others can send two notices to one person. Emptying a table without deleting its rows sends none.
- An error while sending never cancels a save, but a statement timeout does, because Postgres does not let a function catch it.
- After a new release, a tab opened before it does not refresh its server parts until the person goes to another page or reloads. Its queries stay current.
- A failure between the check and the refresh, or one that only the server sees, still loses unsaved text.
- Hosted Realtime, and many people who reconnect together, are not measured.

## 7. Generated types

After every migration run `pnpm supabase:gen:types` against the local database and commit what it writes: `packages/types/src/database.types.ts`, its copy for Edge Functions and the read map. CI fails when one differs from the migrations. Never edit them by hand, and take row types from `Database["public"]["Tables"]` instead of writing an interface.

**The read map** (`packages/hooks/src/reads/read-map.generated.ts`) says which tables each function that clients can call reads, found in the database catalog. Nobody declares it.

- A function that writes is a write, even when it returns data.
- A read that returns a boolean or an id, or that a policy uses, only decides access: it needs a gate entry in `packages/hooks/src/reads/exceptions.ts`. A screen reads rows or JSON.
- A read that uses a table that sends no notice needs an input entry there, with the interval of its timed refetch.
- Only the owner approves an entry in that file or in `authorization-callers.ts` beside it. A project hook asks before an agent edits either one, except when permission prompts are off: then the agent gets the owner's yes in the chat before it adds an entry.
