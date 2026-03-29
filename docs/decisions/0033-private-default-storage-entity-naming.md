---
ID: ADR-0033
TITLE: Private-Default Storage Buckets with Entity-Based Naming
AI_CONTEXT: Load when working on Supabase Storage buckets, file uploads, avatar handling, or bucket naming conventions
DEPENDENCIES:
  - ../database/supabase-foundation.md
---

# 0033. Private-Default Storage Buckets with Entity-Based Naming

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

Blueprint ships as a boilerplate forked for SaaS, marketplaces, admin dashboards, and other app types. The `avatars` bucket was created as public, meaning anyone with the URL pattern could access any avatar without authentication. For multi-tenant forks where org members should only see each other's avatars, this leaks data. Additionally, the project lacked a public bucket for admin-managed branding assets (logos, favicons, OG images) that should be changeable at runtime without a deploy.

## Considered Options

- **Private-by-default with entity-based naming** (chosen): buckets named by content (`avatars`, `app-assets`, `documents`), default to private, public only when explicitly needed
- **Public-by-default with access-pattern naming**: buckets named by access level (`public-assets`, `private-uploads`), default to public for simplicity
- **Org-scoped from the start**: private bucket with SELECT policy that JOINs against `org_members`

## Decision Outcome

**Chosen:** Private-by-default with entity-based naming.

Three sub-decisions:

1. **Avatars bucket changed from public to private.** Authenticated users get signed URLs (300s expiry). `avatar_url` in `profiles` stores the path (`user_id/avatar.webp`), not the full URL. Forks that need org-scoping tighten the SELECT policy with a JOIN. Forks wanting public avatars set `public = true`.

2. **Entity-based bucket naming convention.** Bucket names describe content, not access level: `avatars`, `app-assets`, `documents`, `exports`. Access is configured via the `public` flag and RLS policies. This is clearer than access-pattern naming (`public-assets`, `private-uploads`) because multiple buckets can share the same access level but have different RLS rules and lifecycles.

3. **`app-assets` bucket created as the public bucket.** Admin-only write (INSERT/UPDATE/DELETE require `app_role = 'admin'`). Serves branding assets (logos, OG images, favicons) via CDN. Separates runtime-changeable branding from static `/public` folder assets that require a deploy to update.

### Consequences

- Forks get a secure default: no avatar URL leakage in multi-tenant scenarios
- Avatar display requires signed URLs, adding slight complexity (server-side generation, 300s expiry)
- `getAvatarPublicUrl()` replaced by `getAvatarSignedUrl()` (server-side) for display
- Admin portal (PKO-94) can manage branding via `app-assets` bucket when built
- Future buckets follow entity naming: `org-assets`, `documents`, `exports`, `temp`, `chat-attachments`
