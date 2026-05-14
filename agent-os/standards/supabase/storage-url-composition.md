---
TITLE: Storage URL Composition in Hooks Mappers
AI_CONTEXT: Load when adding or reviewing a hook/RPC/DTO that exposes a column holding a storage path (avatar_url, banner_url, attachment_path, etc.). Defines the single conversion point and forbids passing raw paths to UI consumers.
DEPENDENCIES:
  - agent-os/standards/supabase/response-envelope.md
  - agent-os/standards/global/response-shaping.md
TECH: [supabase, react-query, frontend]
---

# Storage URL Composition in Hooks Mappers

## Rule

DTO fields that surface a storage object MUST contain a full URL ready for `<img src>`, never the raw storage path. The conversion happens **once**, in the hook's mapper function (same place where snake_case becomes camelCase). UI consumers never see paths.

For **public buckets**: compose via `getPublicStorageUrl(supabase, bucket, path)` from `@pareto/db/storage`.
For **private buckets**: compose via `supabase.storage.from(bucket).createSignedUrl(path, expiresIn)` and return the signed URL (still inside the mapper). Caller may need to invalidate the cache before the URL expires.

## Why

The DB column `avatar_url`, `banner_url`, `attachment_path` etc. stores a path like `{userId}/avatar.webp`. The browser does not know this is a storage path; if you pass it as `<img src="00000000.../avatar.webp">`, the browser resolves it relative to the current route, 404s, and silently falls back to whatever fallback the component renders.

Composing in each consumer creates N copies of the same conversion. Forgetting it in one place is invisible until a user opens that screen. Centralizing in the mapper makes the DTO contract explicit: a field named `avatarUrl` is a URL, full stop.

## Pattern

```ts
// packages/hooks/src/use-admin-users.ts
import { createClient } from "@pareto/db";
import type { ParetoClient } from "@pareto/db/types";
import { getPublicStorageUrl } from "@pareto/db/storage";

const AVATARS_BUCKET = "avatars";

function toAdminUser(raw: AdminUserRaw, supabase: ParetoClient): AdminUser {
  return {
    id: raw.id,
    email: raw.email,
    firstName: raw.first_name,
    avatarUrl: raw.avatar_url
      ? getPublicStorageUrl(supabase, AVATARS_BUCKET, raw.avatar_url)
      : null,
    // ...
  };
}

// In queryFn:
const supabase = createClient();
const { data } = await supabase.rpc("get_admin_users", { /* ... */ });
return (data.users ?? []).map((r) => toAdminUser(r, supabase));
```

UI consumer (zero URL logic):

```tsx
const { data: users } = useAdminUsers();
return users.map(u => (
  <Avatar>
    {u.avatarUrl && <AvatarImage src={u.avatarUrl} />}
    <AvatarFallback>{getInitials(u.firstName, u.lastName)}</AvatarFallback>
  </Avatar>
));
```

## Anti-patterns

```ts
// BAD: mapper passes raw path through
return { avatarUrl: raw.avatar_url };

// BAD: consumer composes URL on every render
<AvatarImage src={`${SUPABASE_URL}/storage/v1/object/public/avatars/${user.avatarUrl}`} />

// BAD: consumer adds a useQuery for the URL
const { data: signedUrl } = useQuery(["signed-url", path], () => getSignedUrl(path));
// Roundtrip per consumer; the hook is the right place.

// BAD: raw path as <img src>
<img src={user.avatarUrl} />  // Resolves against current route, 404s.
```

## Cache-busting

For paths with `upsert: true` (like avatars at `{userId}/avatar.webp` overwritten on each upload), the URL stays stable across uploads. The browser may show the old image from cache. Two approaches:

1. **Append a query string in the consumer immediately after upload**:
   ```ts
   onAvatarChange(`${publicUrl}?t=${Date.now()}`)
   ```
   Local override state holds the cache-busted URL until the next reload, at which point the hook re-fetches and the URL from the mapper is fine (Supabase Storage returns 200 with current bytes).

2. **Path-with-version**: use timestamped paths like `{userId}/avatar-{timestamp}.webp`. Adds complexity (old files to clean up). Avoid unless cache-busting is a frequent problem.

The cache-bust query param is local-only and never persisted in the DB; the canonical URL from the hook stays clean.

## When NOT to apply

- Private buckets where the consumer needs control over `expiresIn`: still compose in the mapper but accept the trade-off that the URL has a TTL and the cache may need invalidation before expiry.
- Server components or RSC paths that need image transforms (`getPublicUrl(path, { transform: { width, height } })`): expose both `avatarUrl` (display) and `avatarPath` (raw) in the DTO; let the server-side renderer compose with transforms.

## Checklist for reviewers

When reviewing a new hook or RPC that exposes a storage path:
- [ ] The DTO field is named `*Url`, not `*Path` or `*Key`.
- [ ] The mapper function calls `getPublicStorageUrl` (public) or `createSignedUrl` (private).
- [ ] No UI consumer composes the URL again.
- [ ] If `upsert: true` is used for the underlying file, the consumer cache-busts on write.

## Related

- ADR-0087: Public storage URLs are composed in hooks mappers, not in UI consumers
- `agent-os/standards/supabase/storage-and-images.md`: two-layer image optimization and size tiers
- `agent-os/standards/global/response-shaping.md`: DTO tier shaping principles
