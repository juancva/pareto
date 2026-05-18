---
title: FORCE RLS asymmetry for legal_pages and user_activity is intentional
status: accepted
date: 2026-05-17
tags: [security, rls, supabase, fork-readiness]
supersedes: []
superseded-by: []
---

# 0092: FORCE RLS asymmetry for legal_pages and user_activity is intentional

## Context

Iter-5 of the polish-template workflow added `FORCE ROW LEVEL SECURITY` to `push_tokens` (migration `20260517163000_security_hardening_iter_5.sql`) after the `get_push_tokens_for_users` enumeration vector was discovered. Iter-7 ran `/security-review` against the full `dev` branch diff and the reviewer flagged two remaining tables as missing the same FORCE clause:

- `legal_pages` (terms of service, privacy policy content; admin-editable, publicly readable)
- `user_activity` (last-seen timestamps per user; admin-readable only)

The reviewer recommended a one-line `ALTER TABLE ... FORCE ROW LEVEL SECURITY` per table for symmetry with `push_tokens` and the other 13 user-data tables.

Applying that recommendation naively would break `upsert_legal_page` immediately: it is `SECURITY DEFINER` (runs as the `postgres` table owner, which is exactly the role FORCE targets) and `legal_pages` has zero INSERT/UPDATE policies. With FORCE active and no policy granting writes to the owner, the admin "Save legal page" flow would silently fail with no row mutated (PostgREST returns 200 with empty data, the silent-failure pattern documented in `agent-os/standards/supabase/rls-silent-failures.md`). The same shape applies to `user_activity` for future SECURITY DEFINER writers.

The relevant standard, `agent-os/standards/supabase/rls-pragmatic.md` (FORCE ROW LEVEL SECURITY section), explicitly scopes the FORCE pattern:

> Apply to tables with sensitive data (logs, audit trails, financial records). Not needed on tables where only `authenticated`/`anon` roles query.

`legal_pages` SELECT is bound to `authenticated, anon` (publicly readable when published). `user_activity` SELECT is bound to `authenticated` (admin only). Neither table has a SECURITY DEFINER reader that bypasses its own authorization checks. The "future SECURITY DEFINER bypasses RLS" risk pattern that FORCE was added to `push_tokens` to mitigate (the `get_push_tokens_for_users` enumeration vector, ADR-0090) does not exist on these two tables.

## Decision

`legal_pages` and `user_activity` stay at `ENABLE ROW LEVEL SECURITY` without `FORCE`. The asymmetry with `push_tokens` and the other user-data tables is intentional and documented here.

### Why not FORCE on legal_pages

- **Public SELECT path:** the only SELECT policy is `legal_pages_select_published TO authenticated, anon USING (is_published = true AND deleted_at IS NULL)`. Anon and authenticated are already subject to RLS regardless of FORCE; the policy filters them correctly.
- **Write path is SECURITY DEFINER with its own authorization:** `upsert_legal_page(...)` (migration `20260510185920_harden_upsert_legal_page_actor_id.sql`) is the only writer. It is `EXECUTE`-revoked from `anon` and `authenticated`, granted only to `service_role`. It also rejects a non-null `p_actor_id` from any caller whose `auth.role()` is not `service_role` (defense-in-depth against future GRANT drift). The function is its own access layer; FORCE would not strengthen it.
- **Breakage cost of FORCE without policies:** the admin Settings > Legal tab editor depends on `upsert_legal_page`. FORCE would block all writes (owner role becomes subject to RLS, no INSERT/UPDATE policy exists), making the editor silently no-op.

### Why not FORCE on user_activity

- **Read path is admin-only:** the only SELECT policy is `user_activity_admin_read` gated by `is_admin()`.
- **Write path is SECURITY DEFINER with explicit role check:** `touch_user_activity()` is the only writer (throttled 1/min HOT-update). Like the other SECURITY DEFINER write functions in this project, it carries its own authorization.
- **No anon access at all.**

### Why FORCE on push_tokens is correct

`push_tokens` had a concrete, present-day exploit vector before FORCE: `get_push_tokens_for_users` was `SECURITY DEFINER` granted to `anon` and `authenticated` with no role gate (closed in `20260518004403_harden_get_push_tokens_for_users.sql`). With the function open, any authenticated user could enumerate Expo push tokens by supplying user UUIDs. FORCE on `push_tokens` is the second layer of that fix: even if a future SECURITY DEFINER on the table forgot its role gate, FORCE would block the owner read. There is no equivalent existing or planned SECURITY DEFINER reader on `legal_pages` or `user_activity`.

## Alternatives considered

1. **Apply FORCE + add explicit INSERT/UPDATE policies for service_role.** Closes the theoretical footgun. Costs: a second migration, regression-testing the admin Legal editor end-to-end, ongoing maintenance of policies that exist only to permit a SECURITY DEFINER (a code smell per `rls-pragmatic.md` policy economy guidance). Rejected because the standard explicitly says FORCE is not needed for the access pattern these tables have.

2. **Apply FORCE alone and document the editor as broken.** Closes nothing useful; ships a known regression. Rejected.

3. **Rewrite `upsert_legal_page` and `touch_user_activity` to use BYPASSRLS via a privileged role.** Massive blast radius for a P2 finding. Rejected.

4. **Document the decision and move on (this ADR).** Lowest-risk, aligned with `rls-pragmatic.md`, captures the reasoning so future security audits do not re-flag the same finding. Accepted.

## Consequences

### Positive

- Admin Legal editor and `user_activity` HOT-update path continue to work unchanged.
- Future security reviews can read this ADR instead of re-litigating the FORCE asymmetry. `security-findings.md` references this ADR by ID.
- The reasoning is template-portable: forks inherit both the asymmetry and the rule that maintains it.

### Negative

- Inconsistency with `push_tokens` and the other 13 FORCE-enabled tables. Mitigated by this ADR being part of the standard release of every fork.
- If a future contributor adds a new SECURITY DEFINER reader on either table without its own authorization layer, that function inherits the owner-bypass risk that FORCE would have caught. Mitigated by:
  - `agent-os/standards/supabase/function-security.md` requires all SECURITY DEFINER functions to carry explicit `SET search_path`, `REVOKE EXECUTE FROM PUBLIC`, and an internal role/identity check.
  - `db-reviewer` agent (opus, read-only) flags any new SECURITY DEFINER function without these properties at PR time.

### Fork-time triggers to revisit this decision

A fork should re-evaluate FORCE on these tables if any of these is true:

1. The fork adds a non-admin writer to `user_activity` (e.g., user self-update of their activity row). The current implicit "only SECURITY DEFINER writes" assumption breaks; either add an explicit `INSERT/UPDATE POLICY USING (auth.uid() = user_id)` (preferred) or apply FORCE + new policies for the new writer.
2. The fork adds a SECURITY DEFINER reader on `legal_pages` or `user_activity` that does not carry its own authorization layer. Apply FORCE + the missing policies, or add the missing authorization.
3. The fork stores PII or regulated data in either table (uncommon for legal page text or activity timestamps, but possible if the fork extends the schema). Re-evaluate against `rls-pragmatic.md` FORCE criteria.

## Related fork-readiness notes (consolidated from same iter-7 review)

These are not part of the FORCE decision but share the same fork-readiness theme and are captured here so a single ADR covers the iter-7 follow-ups:

### Avatars bucket is public (PII fork warning)

Migration `20260511044515_avatars_bucket_public.sql` flipped the `avatars` bucket from private (signed URL) to public. The decision was intentional for a generic SaaS template (eliminates the signed-URL roundtrip on every avatar render, simplifies caching). Storage path is `{user_id}/avatar.webp` which is enumerable by UUID, but an avatar image has no PII payload.

Fork warning: **revert to private + signed URLs if your fork uses the `avatars` bucket for PII-laden imagery (KYC photos, medical images, ID documents, anything HIPAA / GDPR Article 9 sensitive).** Steps to revert:

1. New migration `ALTER TABLE storage.buckets ... SET public = false` (or `UPDATE storage.buckets SET public = false WHERE id = 'avatars'`).
2. Switch `packages/db/src/storage.ts` consumers from `getPublicStorageUrl(...)` to `createSignedUrl(..., ttl)` in the hook mappers (`useProfile`, `useAdminUsers`, `useAdminAuditLogs`).
3. Update `docs/database/supabase-foundation.md` Storage section to reflect the change.

### Mobile avatar upload bypasses Edge Function (DEBT-014)

`apps/mobile/src/lib/storage/avatar.native.ts` calls Storage REST directly with the user JWT instead of routing through `storage-create-upload-url` (the web path). Storage RLS still enforces `foldername[1] = auth.uid()`, so the attack surface is bounded to "user spams their own avatar slot." The historical blocker was RN FormData / Blob serialization. Tracked as DEBT-014 in `docs/product/app-snapshot.md`; revisit when mobile uploads other entity types (where the per-user EF rate limit and DB row creation become load-bearing).

## Cross-references

- Standard: `agent-os/standards/supabase/rls-pragmatic.md` (FORCE ROW LEVEL SECURITY section)
- Standard: `agent-os/standards/supabase/rls-silent-failures.md` (why naive FORCE breaks the editor)
- Standard: `agent-os/standards/supabase/function-security.md` (SECURITY DEFINER guardrails that compensate)
- Standard: `agent-os/standards/global/ai-balance.md` (when to relax a "for symmetry" rule)
- ADR-0090: `0090-storage-shared-core-and-edge-functions.md` (storage Edge Function pattern that mobile bypasses)
- Migration: `20260517163000_security_hardening_iter_5.sql` (push_tokens FORCE, sibling decision)
- Migration: `20260518004403_harden_get_push_tokens_for_users.sql` (the exploit vector FORCE was layered defense for)
- Findings: `security-findings.md` (P2 entries reference this ADR as resolution)
