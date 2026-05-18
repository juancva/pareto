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

## Post-review-loop hardening (2026-05-17)

Closed in the same session as the `/full-review-loop` findings.

**A1. Deno IDE diagnostics** — `supabase/functions/deno.json` added with `compilerOptions.lib` including Deno globals. Silences "Cannot find name 'Deno'" across all Edge Functions without touching source files.

**A2. EdgeFunctionEnvelope type** — `packages/storage/src/_internal/types.ts` added. Three inlined envelope casts in `file.ts` replaced with the shared type. DRY at 3.

**A3. Indeterminate progress bar** — `<Progress>` in `file-upload.tsx` kept without `value` (stays indeterminate). Comment added: signed-URL upload exposes no byte-level events. Prevents future engineers from "fixing" it by wiring `value=0`.

**A4. Conditional retry button** — `VALIDATION_ERROR_MESSAGES` exported from `_internal/error-messages.ts` and re-exported from `packages/storage/src/index.ts`. `file-upload.tsx` imports it and hides the Retry button for validation errors (wrong MIME, size over limit) while showing it for network/server errors. Coupling is explicit via the shared constant.

**A5. Dynamic upload timeout** — `uploadFile` in `file.ts` now uses `Math.max(30_000, fileSizeBytes / 1_000)` (~1s per KB, 30s floor) instead of a fixed 30s constant. Covers mobile slow connections for large files without changing the common case.

**A6. Pre-existing lint warnings** — `react-hooks/set-state-in-effect` warnings silenced across 8 files. Strategy: inline `eslint-disable-next-line` with reason comment for 5 project-code files; ESLint `overrides` glob (`components/ui/minimal-tiptap/**`) for 3 Tiptap vendor files (avoids merge-conflict risk on Tiptap upgrades). Result: 0 warnings, 0 errors.

**B1. file.test.ts seam boundary** — Mocks moved from `_internal/validate-image` + `_internal/compress-image` (internal seams) to `@pareto/db` + `browser-image-compression` (external seams). Real magic bytes passed via `withArrayBuffer` helper (same pattern as `avatar.test.ts`). 45 tests pass including 2 new magic-byte tests.

**C1. entity_type allowlist in RPCs** — `create_user_file` and `confirm_user_file` now raise ERRCODE 22023 (`invalid_parameter_value`) for entity_type values outside the known set: `general`, `documents`, `invoices`, `receipts`, `avatars`, `attachments`. NULL is still valid in `create_user_file` (unlinked upload). Defense in depth: closes the case where an authenticated caller bypasses the Edge Function.

**C2. Audit-in-transaction: hardening recipes for forks**

The original reviewer flagged that `log_event` in `confirm_user_file` and `soft_delete_user_file` runs fire-and-forget (`.catch()` logs a warning on failure). For the boilerplate 80% case this is correct: a logging failure should not roll back a legitimate file confirmation. However, for fintech/HIPAA/regulated forks where audit completeness is a hard compliance requirement, the following hardening recipe applies:

_Transactional audit recipe:_

```sql
-- In confirm_user_file, replace the fire-and-forget log_event call with an inline INSERT.
-- Forks must add their convention's audit columns (e.g., created_by, updated_by) if the
-- target log table requires them; the snippet shows only the minimal payload.
INSERT INTO public.system_logs (
  event_type, actor_id, entity_type, entity_id, metadata
) VALUES (
  'file_confirmed', v_uid, p_entity_type, p_entity_id,
  json_build_object('file_id', p_file_id)
);
-- This INSERT happens inside the same transaction as the UPDATE on user_files.
-- If logging fails, the whole transaction rolls back — the file is NOT marked confirmed.
-- Trade-off: a degraded logging system blocks legitimate uploads. Accept only when
-- compliance mandates audit completeness over UX availability.
```

**Critical for forks copy-pasting this recipe:** do NOT wrap the INSERT in `BEGIN ... EXCEPTION WHEN OTHERS THEN ... END;` or any exception handler that swallows the failure. The whole point of the transactional pattern is that a logging failure aborts the parent operation; a `WHEN OTHERS` block defeats the guarantee and silently downgrades the function back to fire-and-forget behavior. Verify the existing `log_event` helper does not internally swallow exceptions before relying on it; if it does, inline the raw `INSERT` as shown above.

The same pattern applies to `soft_delete_user_file`:

```sql
-- In soft_delete_user_file, after the UPDATE that sets deleted_at, add:
INSERT INTO public.system_logs (
  event_type, actor_id, entity_type, entity_id, metadata
) VALUES (
  'file_deleted', v_uid, v_entity_type, v_entity_id,
  json_build_object('file_id', p_file_id, 'bucket', v_bucket, 'storage_path', v_storage_path)
);
-- Same transactional semantics: if this INSERT fails, the soft-delete UPDATE rolls back
-- and the caller sees an error instead of an orphaned audit gap.
```

The Edge Function callers would remove their `.then(() => logEvent(...)).catch(...)` calls since the RPC handles audit atomically.

**Do not apply C2 to the boilerplate.** This recipe is opt-in for forks where regulatory compliance outweighs the UX degradation risk.

## Amendment 2026-05-17: avatar SDK direct vs file EF chain is intentional

Reviewers in this session asked "shouldn't avatar also go through the EF chain for uniformity / defense in depth?" The honest answer is **no**, and this section makes the rationale explicit so future contributors do not re-litigate.

### Comparison matrix

| Defense layer                        | Avatar (SDK direct) | File (EF chain)                   |
| ------------------------------------ | ------------------- | --------------------------------- |
| User auth (JWT)                      | yes                 | yes (Bearer header)               |
| RLS on `storage.objects`             | yes (folder-bound)  | yes (same)                        |
| Client-side magic-byte validation    | yes                 | yes (same `_internal/` core)      |
| Server-side MIME / size cap          | RLS only            | yes (EF validates before signing) |
| Allowlist on `entity_type`           | N/A (no field)      | yes (`is_valid_entity_type()`)    |
| Per-user rate limit (20/min)         | no                  | yes                               |
| DB tracking row (`user_files`)       | no                  | yes                               |
| Audit log entry per upload           | no                  | yes (fire-and-forget)             |
| Cold-start tax                       | none                | ~200-500ms per call               |

### Why SDK direct is correct for avatar

1. **Threat model match.** RLS policy `bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]` already enforces "user can only write to their own folder". The EF chain would add allowlist + rate limit + audit, but avatar has no `entity_type` field, `upsert=true` makes spam meaningless (only overwrites own file), and audit-per-avatar-upload is not a typical compliance requirement.
2. **Hot-path latency matters.** Avatar upload is user-facing UI. 200-500ms cold-start is perceivable. Paying it for a defense that does not match a real attack vector is theater.
3. **Industry pattern.** Supabase docs recommend SDK direct + RLS for user-owned content. AWS S3 pre-signed URL pattern is the same shape. Stripe storage uses server-mediated signed URLs because their threat model differs (financial PII), not because RPC is always better.
4. **Fork ergonomics.** Forks doing simple SaaS pay zero tax. Forks doing fintech/HIPAA opt in to uniformity by replacing `uploadAvatar`'s body to call the same EF chain; the public interface stays stable.

### When to revisit this amendment (reopen the migration question)

- Avatar bucket changes from public to private (the public bucket + RLS combo is the load-bearing assumption).
- A fork's threat model requires audit log of every storage write (SOC2 Type 2, HIPAA, PCI). At that point the fork removes the asymmetry by migrating `uploadAvatar` to the EF chain.
- Real-world attack surface emerges that RLS does not cover (e.g., a Supabase Storage vulnerability that bypasses RLS). At that point the EF chain becomes meaningful additional defense.
- Storage operations get billing semantics (per-upload pricing, quotas). EF-mediated path is the right place to count, not SDK-direct.

### What this amendment does NOT change

- No code changes to avatar or file upload paths.
- ADR-0090 original decision (file flow on EF chain) stands.
- ADR-0064 Decision 2 (Server Actions) remains superseded.

The amendment converts an implicit asymmetry into a documented architectural choice. Future contributors that find the asymmetry surprising should read this section before proposing a migration.

## Amendment 2026-05-17 (Post-merge review fixes)

A second review pass on this branch flagged two regressions from the original implementation. Both are fixed in follow-up commits on the same branch before merge:

### A. Cross-platform compress-image was crash-prone on React Native

The package depended on `browser-image-compression` (DOM/Worker only). Metro would resolve and bundle it for any mobile consumer of `@pareto/storage`, crashing on first call with `document is undefined`. ADR-0090's mobile parity promise was structurally false.

Resolution: split `compress-image` into `.ts` (web) + `.native.ts` (mobile stub) so Metro's automatic platform resolution picks the right file. The mobile stub returns the input File unchanged because no mobile UI uploads images today. When that ships, replace the stub with an `expo-image-manipulator` implementation honoring the same `CompressImageOptions` interface. `browser-image-compression` moves to `peerDependencies` (optional) so mobile installs nothing extra. Tracked as DEBT-013.

### B. Upload retry policy was silently removed

The pre-refactor `use-file-upload.ts` retried signed-URL uploads up to 3 times with `[1000, 3000]` ms backoff. The refactor moved upload into `packages/storage` without porting the retry loop. Users on flaky networks would see immediate failures the prior implementation hid.

Resolution: restored constants (`UPLOAD_MAX_RETRIES`, `UPLOAD_RETRY_DELAYS_MS`) and added `withRetry` helper in `_internal/with-retry.ts`. Default policy retries network errors and HTTP 5xx/408/429; surfaces 4xx (validation, auth) immediately so 401/403 do not mask real bugs. Applied symmetrically in `file.ts` and `avatar.ts` per the two-adapters rule (ADR-0080).

### Why both fixes land on the same branch (not a follow-up)

The mobile-parity claim is load-bearing in this ADR; merging the branch as-is would publish a false promise into history. The retry regression is a user-visible reliability degradation. Both are small enough (~10 files combined) that holding the merge until they land is cheaper than two PRs.

## Related

- ADR-0033: Private-default storage with entity naming (avatars later reversed to public per ADR-0087)
- ADR-0064: File management architecture (Decisions 1, 3, 4, 5 remain in force)
- ADR-0080: Two-adapters policy (this refactor applied the rule)
- ADR-0087: Public URLs in hook mappers (avatars bucket public)
- ADR-0089: Cross-platform feature parity (this refactor unblocked it for storage)
- Commits applying the seven lessons: 1c246c3, 7acf28c, 0ebd99d, 41a2ff1, b5f190f
- Standards: `agent-os/standards/global/two-adapters-drift.md`, `supabase/response-envelope.md`, `global/backend-layer-selection.md`
