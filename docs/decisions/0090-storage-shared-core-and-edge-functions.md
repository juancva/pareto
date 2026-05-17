---
TITLE: Storage Shared Core + Edge Functions Migration
AI_CONTEXT: Load when working on file uploads, avatar uploads, packages/storage, or storage Edge Functions. Supersedes ADR-0064 Decision 2 only.
DEPENDENCIES:
  - ./0033-private-default-storage-entity-naming.md
  - ./0064-file-management-architecture.md
  - ./0080-two-adapters-policy-runtime-split-utilities.md
  - ./0087-public-urls-in-hooks-mappers.md
  - ./0089-cross-platform-feature-parity.md
  - ../architecture/technical-inventory/edge-functions.md
TECH: [nextjs, supabase, monorepo, deno]
---

# ADR-0090: Storage Shared Core + Edge Functions Migration

**Status:** Accepted
**Date:** 2026-05-17
**Deciders:** JC (Pareto owner), Claude (executor)
**Supersedes:** ADR-0064 Decision 2 (Server Actions for upload URLs). Decisions 1, 3, 4, 5 of ADR-0064 remain in force.

## Context

The storage module (`apps/web/lib/storage/`) had three latent problems that came due simultaneously:

1. **Cross-platform parity.** ADR-0089 mandates that business logic shared between web and mobile lives in `packages/` (cross-platform) and is served by Edge Functions (rollback-safe, JWT-authenticated). The original ADR-0064 chose Server Actions for upload URL generation: web-only by construction. Mobile parity would require either forking the flow or migrating to Edge Functions. With files (documents, attachments) about to land as the next feature, the migration could not be deferred without locking in drift.

2. **Lesson drift between avatar and file flows.** Avatar upload suffered four rounds of fixes (commits 1c246c3, 7acf28c, 0ebd99d, 41a2ff1) that produced reusable lessons: `useWebWorker: false` for Radix Dialog hangs, 60s `cacheControl` for upsert flows, `toUploadUserMessage` for raw Supabase errors, 30s timeout safety net, magic-byte validation for browser MIME lies. None of these had propagated to the generic file upload path. Without intervention, the upcoming files caller would re-suffer the same bugs.

3. **Shallow module dressed as deep.** ADR-0064 prescribed a two-phase upload flow (`createUploadUrl` then `confirmFileUpload`) for entity linking, but no production caller existed yet. The module's interface was shaped for a use case that did not exercise it; `confirmFileUpload` and `deleteFile` were scaffolding without callers. Deletion test on production callers revealed avatar and the file hook were the only real consumers.

## Decision

**Three coupled changes shipped together** as one refactor:

### 1. Shared core in `packages/storage/`

A new package exposes two adapters over a private `_internal/` core:

```
packages/storage/src/
  _internal/
    constants.ts       (buckets, MIME, sizes, UPSERT_CACHE_CONTROL)
    validate-image.ts  (magic-byte validation, L5 lesson shared)
    compress-image.ts  (browser-image-compression wrapper, useWebWorker:false default, L1)
    error-messages.ts  (toUploadUserMessage, L3)
    timeout.ts         (withUploadTimeout, L4)
  avatar.ts            (Adapter 1: uploadAvatar, getPublicAvatarUrl)
  file.ts              (Adapter 2: uploadFile, linkFile, deleteFile)
  index.ts
```

Both adapters share the same internals; lessons learned in one propagate to the other automatically (two-adapters rule, ADR-0080).

`apps/web/lib/storage/avatars.ts` and `constants.ts` are re-export shims pointing at `@pareto/storage`. Zero changes required at caller sites (`admin/avatar-uploader.tsx`, `components/file-upload.tsx`).

### 2. Edge Functions replace Server Actions

Three new Deno Edge Functions replace the deleted server actions:

| Edge Function | Replaces | Auth | Rate Limit |
|---|---|---|---|
| `storage-create-upload-url` | `createUploadUrl` Server Action | Bearer JWT via `supabase.auth.getUser()` | 20 req/min per user |
| `storage-confirm-file` | `confirmFileUpload` Server Action | same | 20 req/min per user |
| `storage-delete-file` | `deleteFile` Server Action | same | 20 req/min per user |

All three:
- Use the canonical `_examples/business-logic/index.ts` pattern.
- Consume existing shared utilities (`_shared/supabase-client.ts`, `_shared/logger.ts`, `_shared/cors.ts`, `_shared/envelope.ts`, `_shared/rate-limit.ts`).
- Call the same RPCs (`create_user_file`, `confirm_user_file`, `soft_delete_user_file`) without modification. RLS in the RPC remains SSoT for authorization.
- Return `{ data, error: null }` on success, `{ data: null, error: { code, message } }` on failure (per `supabase/response-envelope` standard).
- Map RPC error codes: 40001 -> 409 conflict, P0002 -> 404 not found, 42501 -> 403 forbidden.

The `@pareto/storage` `file.ts` adapter invokes them via `supabase.functions.invoke()` which auto-attaches the caller's session token. Same code path works for web and mobile.

### 3. Rate-limit hardening

The three EF apply `_shared/rate-limit.ts` with a **per-operation key** (`storage:create:{user.id}`, `storage:confirm:{user.id}`, `storage:delete:{user.id}`) and config `{ maxRequests: 20, windowSeconds: 60 }`. Per-operation keys prevent a flood on one operation from starving sibling operations (the normal upload flow uses create + confirm, so a shared key would halve the legitimate user's quota). Exceeded calls return HTTP 429 with `Retry-After` and rate-limit headers. Threshold is generous enough to never block legitimate UX yet tight enough to throttle abuse. The previous Server Actions had no rate limit.

### 4. Upload URL ordering

`storage-create-upload-url` runs the `create_user_file` RPC **first**, then mints the signed URL. If the RPC fails (auth, RLS, validation), no orphan signed URL exists. If the signed URL minting fails after the RPC succeeds, the orphan `user_files` row carries `is_confirmed = false` and is queryable by a janitor cron. This trade favors the recoverable failure mode (DB row that can be cleaned) over the unrecoverable one (signed URL that bypasses the `user_files` audit trail).

## Lessons applied to the file flow (by construction)

| Code | Lesson | How applied |
|---|---|---|
| L1 | `useWebWorker: false` for image compression | Default in shared `compressImage`; cross-reference comment in `avatar.ts` and `file.ts` |
| L2 | 60s `cacheControl` for upsert flows | `UPSERT_CACHE_CONTROL` constant in `_internal/constants.ts` |
| L3 | User-friendly error mapping | Shared `toUploadUserMessage` |
| L4 | 30s timeout safety net | Shared `withUploadTimeout` wraps every storage operation |
| L5 | Magic-byte validation, not MIME header trust | Shared `validateImageMagicBytes` used by both adapters when content is image |
| L6 | Storage RLS exception comment | Header comment in `avatar.ts` and `file.ts` clarifying this is not a license for `supabase.from()` from frontend |
| L7 | Bucket creation via migration (parity dev/staging/prod) | Verified `files` bucket has a migration; see Section 10 of `supabase-foundation.md` |

## Consequences

**Positive:**
- Mobile parity for upload from day one. `packages/storage` consumable from `apps/mobile` without a fork (pending mobile UI implementation).
- Zero caller-side changes; the refactor is invisible to product code.
- Lessons from avatar suffering propagate to files automatically via the shared core.
- Edge Functions survive Vercel rollback (relevant later when storage triggers downstream effects like billing or notifications).
- Rate limit closes a DoS vector the boilerplate would have shipped open.

**Negative / accepted:**
- Cold-start latency on Edge Functions (~200-500ms) vs warm Server Action (~20ms). Acceptable for upload flow: compression and signed URL roundtrip already consume 300-800ms; user-perceivable delta < 10%.
- Magic-byte validation kept client-side only. Forks needing fintech-grade defense in depth can add server-side magic-byte verification in the EF as a hardening opt-in (documented). The current 50MB hard cap plus folder-scoped RLS bounds the blast radius for the 80% case.
- Progress reporting in `useFileUpload` becomes 0 -> 100 (no granular byte progress without XHR-level instrumentation). Acceptable for boilerplate; forks needing detailed progress can replace the hook's body without changing its interface.

## Alternatives considered

- **Keep Server Actions and add a separate mobile path.** Rejected: locks in drift between two implementations of the same business logic. Two adapters with a shared semantic contract are exactly what ADR-0080 protects against; here we have one logical operation, not two.
- **Migrate to Edge Functions but skip the shared core.** Rejected: would have re-suffered the seven avatar lessons in the file flow. The whole point of doing both together is that the EF migration is the cheaper moment to deduplicate.
- **Defer the EF migration as a follow-up.** Rejected by JC during plan-review: would require porting the seven lessons into Server Actions first, then re-porting into Edge Functions later. Cheaper to do both now.

## When to revisit

Reopen when any of:
- Mobile ships an upload UI and discovers latency or behavior mismatch with web.
- A third adapter appears (e.g., admin bulk import) that would justify extracting a deeper interface.
- Forks consistently override the in-memory rate limit (signal that Redis-backed rate-limit should be a Pareto default).
- Granular upload progress becomes required at scale (then replace `useFileUpload` internals with XHR-tracked uploads or TUS).
- Server-side magic-byte verification becomes a fork-default requirement (then port `validateImageMagicBytes` to a Deno utility under `_shared/`).

## Related

- ADR-0033: Private-default storage with entity naming (avatars later reversed to public per ADR-0087)
- ADR-0064: File management architecture (Decisions 1, 3, 4, 5 remain in force)
- ADR-0080: Two-adapters policy (this refactor applied the rule)
- ADR-0087: Public URLs in hook mappers (avatars bucket public)
- ADR-0089: Cross-platform feature parity (this refactor unblocked it for storage)
- Commits applying the seven lessons: 1c246c3, 7acf28c, 0ebd99d, 41a2ff1, b5f190f
- Standards: `agent-os/standards/global/two-adapters-drift.md`, `supabase/response-envelope.md`, `global/backend-layer-selection.md`
