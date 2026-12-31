# Supabase RPC / RLS

## Data access goes through functions

A function that writes for a signed-in user starts with `require_active_user()`. A role check asks `is_admin()` or `my_memberships()`; both refuse a deactivated user.

A write about an organization starts with `lock_organization_as_member()` or `lock_organization_as_manager()`, or a person removed a moment before still writes. Filter a record id by `organization_id` too.

An audit row names the changed fields, not their values, when the values are personal data: audit rows are never deleted. It keeps a role or a status.

Never grant a function that counts tries to `anon` or `authenticated`: the caller can make the request fail afterwards and undo the count. For the same reason it answers with a status, never an error. `api_gate.limit_calls()` is the exception: it limits saved rows, and a call that fails saves none.

**A bulk action is a single call with a cap of rows**, such as an import or an edit of many records. One call for each row reaches the limit, and stops halfway.

In an Edge Function, pass the error of every call made with the person's session to `throwIfOverCallLimit()` first, or the person gets a 500 instead of a 429.

## RLS policy rules

- **A policy names its operation**, never `FOR ALL`, and an operation has one policy unless two groups of people need different rules. Postgres joins them with `OR`, so each one opens the table alone. Look at the existing ones first: `SELECT policyname, cmd, qual, with_check FROM pg_policies WHERE tablename = '<table>'`.
- In a policy, wrap each helper call in a `SELECT`, such as `(SELECT public.get_my_actor_id())`, so it runs once for each statement and not for each row.
- A rule on `UPDATE` must also be on `INSERT`, or a user escalates privileges.

### Organizations

- Never decide access with an organization stored in the token: two tabs share it, and a removed role lasts until the token renews. `my_memberships()` asks the database every time.
- Whatever changes an owner locks the organization before the profile, or two calls can deadlock.
- If retiring a login leaves an organization without a usable owner, recover the login of its authorized owner before you change its memberships.

### Profiles and files

- Nothing is stored in the `files` bucket without a `user_files` row, or the daily cleanup job deletes it after a day. A `CHECK` keeps that row inside the folder of its owner.
- In `avatars`, the cleanup deletes after a day each photo in a user's folder that is not their current one.

### Accepted risks

- The `avatars` bucket is public: never store identity documents, medical images or anything sensitive in it.
- Image content is checked only in the browser. Repeat the check on the server before other people can download the files.
- No limit on how much one person stores: before strangers can upload, keep the Supabase spend cap on and add a total to `create_user_file()`.
- The gate does not count calls without a session, writes with the secret key, Storage or Realtime: an entry open to strangers needs its own limit.
- Sign-up still lets a script learn whether an email has an account. In finance or health, put sign-up behind a server endpoint that answers the same for both.
- The CSP allows inline scripts, so never render user HTML without `sanitizeLegalPageHtml()`.
- A password login counts in `token_refresh`, not in `sign_in_sign_ups`. Do not lower it: the web server renews every session from its own addresses, so real people would be logged out.
- A new browser call that signs in, signs up, resends or resets a password goes through `useHumanCheck()`: without its token it works in local and preview and fails in production.

## Response shapes

An RPC returns its data with no wrapper and raises an error to refuse. An Edge Function or HTTP handler returns `{data, error}` and an HTTP status.

Offset pages: count the matching rows first and pass the count to `public.offset_page()`. Copy `get_admin_users`.

## getUser() or getClaims()

`getClaims()` trusts the token, so for up to an hour it misses a ban, a deactivation or a logout. Use it only in `proxy.ts` and to choose what to show, never to grant access.

A protected page calls `requireActiveUser()` or `requireRole()`, which read the profile from the database. The scan of pages covers only the folder `(app)`: no test finds a protected page outside it.

The service role skips row security and has no signed-in user: check the person before the call, and pass their id to a function that asks for the actor.

## Session and proxy.ts

`apps/web/proxy.ts` is not the security boundary: every protected page and action checks the user again.

- Never call `getUser()` or the database in `proxy.ts`: it runs on every request.
- The session cookie cannot be `HttpOnly`: the browser client reads the session from it.

### Public paths

A new public file, such as one under `/.well-known/`, goes in `PUBLIC_FILES` (`apps/web/lib/auth/routes.ts`), or it answers 307 to `/login` with no error in the logs.

### Redirects and logout

- An expired session keeps `return-url`; a deliberate logout does not, because on a shared device the path can reveal what the previous person was doing.
- Log out with `signOut({ scope: "local" })`: the default ends the sessions of the person on every device.
- Recognize Supabase auth errors with `isAuthError()`, never with `"status" in err`, which matches any HTTP error.

### Role claim

Never name a token claim `role`: it is reserved, and using it breaks RLS. `app_role` only chooses the destination.

### Email links and codes

- Only `/callback` and `/confirm` create the session from an email link, so `emailRedirectTo` points to one of them, never to the final page.
- Opening `/confirm` never spends the code, because mail scanners open links: a button does. The browser calls `verifyOtp`, not the server, so that Supabase Auth limits each visitor and not everyone together.
- A sign-up has no link, because a link can open in a tab that does not know the password. The email carries six digits, typed in the tab that holds it, and `/confirm` refuses sign-up links. The code is ours, because Supabase Auth limits wrong tries by visitor and not by code, so someone with many addresses could guess it. The browser redeems it through the Edge Function `redeem-sign-up-code`.

## Realtime

Never await a Supabase call inside an `onAuthStateChange` callback: it can deadlock the client.

### RSC boundary

Mutable data, such as a name or a role from a guard, never travels as a prop from a Server Component to a client component: the prop freezes while the cache moves on.

An action that changes data of a server-only page calls `updateTag()`: `revalidateTag()` serves the old page to the live refresh.

Add a new static page with live data to `STATIC_PAGES_WITH_LIVE_DATA` in `next.config.ts`, or Chrome shows each change one version late. Never add a dynamic page: it would lose its `no-store`.

### Who hears about a change

Do not add a topic for an organization: a former member could keep hearing it for up to an hour.

### Known limits

- One notice goes to each person who sees the row: before you announce a table that changes often, count people times changes against the realtime quota of the plan.
- Emptying a table without deleting its rows one by one sends no notice.

## Exceptions to live reads

Only the owner approves an entry in `exceptions.ts` or `authorization-callers.ts` of `packages/hooks/`. With permission prompts off no hook asks: get the yes in the chat first.
