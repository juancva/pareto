---
title: "ADR-0087: Public storage URLs are composed in hooks mappers, not in UI consumers"
status: accepted
date: 2026-05-11
deciders: juancva
tech: [supabase, frontend, react-query]
---

# ADR-0087: Public storage URLs are composed in hooks mappers, not in UI consumers

## Context

`profiles.avatar_url` and similar columns store the storage **path** (`{userId}/avatar.webp`), not a URL. Until 2026-05-11, the React Query hooks (`useProfile`, `useAdminUsers`, `useAdminAuditLogs`) exposed `avatarUrl: string | null` mapping the raw `avatar_url` column 1:1 from snake_case to camelCase.

The UI consumers (admin users table, edit-user dialog, profile form, avatar uploader) then had to convert the path to a URL before rendering. Some consumers forgot this conversion entirely and passed the raw path as `<img src>`, which the browser resolved against the current route and 404'd, silently falling back to initials. Others composed signed URLs via a separate `useQuery`, which worked but added a roundtrip per consumer and contradicted the bucket's public-by-default model.

This pattern violated the "single transformation point" principle: every consumer paid the same conversion cost, and each consumer was a place the conversion could be forgotten.

## Decision

**Storage paths are converted to full public URLs inside the hook's mapper function**, in the same step that snake_case is converted to camelCase. UI consumers receive `avatarUrl: string | null` containing a ready-to-render URL (or `null` when no avatar).

Composition uses `getPublicStorageUrl(supabase, bucket, path)` from `@pareto/db/storage`, which is a thin wrapper over `supabase.storage.from(bucket).getPublicUrl(path)`. The URL stays in sync with whatever `supabaseUrl` was used to construct the client (local, preview, prod).

This applies to ALL hooks that surface storage path columns:
- `useProfile` (`avatar_url` -> `avatarUrl`)
- `useAdminUsers` (`avatar_url` -> `avatarUrl`)
- `useAdminAuditLogs` (`user_avatar_url` -> `userAvatarUrl`)
- Any future hook that exposes a storage path column.

The same pattern extends to other public buckets (banners, attachments meant for public display). Private buckets continue to use `createSignedUrl(path, expiresIn)` inside the consumer that needs the URL.

## Consequences

**Positive**
- UI consumers cannot accidentally render a raw path. The DTO contract says "URL", and the mapper enforces it.
- One conversion point per hook. Adding a new consumer requires zero URL-handling code.
- Eliminates the `useQuery(['avatar-signed-url', path])` roundtrip that profile-form previously used.
- Mobile (Expo) gets the same DTO shape, no platform-specific URL composition needed.

**Negative**
- Mapper functions now require the supabase client as a second parameter (small ergonomic cost).
- For caches that store the DTO, the URL is baked in. If the storage origin changes (host migration), cached entries hold stale URLs until the cache is invalidated. Acceptable: `staleTime` is typically short and URL composition is cheap.

**Neutral**
- Path-only computation (e.g., a future server-side renderer that wants to compose a URL with image transforms) still has `supabase.storage.from(bucket).getPublicUrl(path, { transform })` available; the DTO `avatarUrl` is one ready-to-render URL, but the original path lives in the DB if a richer transform pipeline is needed later.

## Related

- Standard: `agent-os/standards/supabase/storage-url-composition.md` (this convention)
- ADR-0062: Backend Layer Selection (RPC > EF > RH > SA) — the same DTO-shaping pattern
- Migration: `supabase/migrations/20260511044515_avatars_bucket_public.sql` (avatars bucket made public)
- Helper: `packages/db/src/storage.ts` (`getPublicStorageUrl`)
