# User State Verification

Use `getUser()` for any operation that mutates data or escalates privilege. `getClaims()` reads the JWT locally — it cannot detect banned, soft-deleted, or deactivated users until the token expires.

## The Core Problem

A user is deleted or banned at 2:00 PM. Their JWT doesn't expire until 3:00 PM. During that 1-hour window:

- `getClaims()` returns valid user data (reads JWT, no server call)
- `getUser()` returns an error (validates with Supabase Auth server)

If mutations use `getClaims()`, a banned or deleted user can still write data for up to 1 hour after being banned.

## Decision Table

| Situation                             | Use           | Reason                                    |
| ------------------------------------- | ------------- | ----------------------------------------- |
| `proxy.ts` (every request)            | `getClaims()` | Performance — no network call per request |
| Server Component, read-only page      | `getClaims()` | Fast, sufficient for gating display       |
| Server Action with mutation           | `getUser()`   | Catches banned/deleted users              |
| Role change or account operation      | `getUser()`   | Freshness required                        |
| Destructive action (delete, transfer) | `getUser()`   | Must verify current state                 |
| Admin operation                       | `getUser()`   | Revoked sessions must not reach admin     |

## Code Examples

```ts
// ❌ Wrong for mutations — stale JWT valid until expiry
export async function deletePost(postId: string) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Unauthorized" };
  // banned user can still reach here for up to 1 hour
}

// ✅ Correct for mutations — validates with Auth server
export async function deletePost(postId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" }; // catches banned/deleted/deactivated
}
```

```ts
// ✅ OK for proxy — getClaims() is correct here (performance)
const { data } = await supabase.auth.getClaims();
const user = data?.claims;
if (!user && !isPublicRoute(pathname)) redirect("/login");
```

## User States That `getClaims()` Cannot Detect

- **Soft-deleted:** `deleted_at` set on `profiles` table — JWT still valid
- **Banned:** Supabase Dashboard ban — JWT still valid until expiry
- **Deactivated:** Custom `is_active = false` field — JWT still valid
- **Session revoked:** Admin revoked session server-side — JWT still valid

`getUser()` makes a network call to `/auth/v1/user` which checks server-side session state, catching all of these.

## Rules

- `getClaims()` in `proxy.ts` only — do not use for mutations or admin operations.
- `getUser()` in every Server Action that writes, deletes, or reads sensitive data.
- If you add a soft-delete or ban mechanism, add a corresponding `getUser()` check on all write paths.

See also: `global/server-actions-security`, `supabase/session-proxy-pattern`, `frontend/route-protection-patterns`
