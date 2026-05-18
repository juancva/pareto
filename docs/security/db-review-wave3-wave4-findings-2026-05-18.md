# DB Review: Wave 3 (TS hooks) + Wave 4 (Indexes)

Branch: `feat/db-review-loop` (3 ahead of `dev`)
Reviewer: db-reviewer skill, run 2026-05-18
Baseline: `dev`. Prior waves: 1A (3bff591), 1B (380eb7c), 2 (343bc11).

This is a fresh scan. Items already deferred in `security-findings.md` (P3, ADR-0092 / DEBT-014) and items closed by Waves 1A/1B/2 are NOT re-flagged.

## Wave 3: TypeScript hooks DB review

Surface scanned (10 files, ~1.3k LOC):

```
packages/hooks/src/{use-admin-audit-logs, use-admin-users, use-app-settings,
  use-legal-pages, use-notification-flags, use-notifications, use-profile,
  use-realtime-channel, use-realtime-profile, use-server-synced-field}.ts
apps/web/lib/hooks/{use-admin-users, use-admin-update-user}.ts
```

### Findings

| # | Sev | File:line | Issue | Recommendation |
|---|-----|-----------|-------|----------------|
| W3-1 | P2 | `packages/hooks/src/use-admin-audit-logs.ts:139-149` | Cursor envelope uses `total_count` (snake_case from RPC). Standard `supabase/response-envelope` says cursor pages should omit `total` unless paid; here it is paid (first page) and exposed. Hook maps to `totalCount`. Naming inconsistency vs offset envelope's `total` (used by `get_admin_users` + `get_my_notifications`). | **DEFER**. Hook + RPC are consistent; the optional-total extension is documented in the RPC body. Renaming requires migration + hook + UI change for cosmetic gain. Capture as ADR if forks ask. |
| W3-2 | P3 | `packages/hooks/src/use-admin-audit-logs.ts:155` | `meta: { errorHandler: console.error(...) }` raw console call. `use-admin-users.ts:153` same pattern. Outside the `toAppError` allowlist guard (ADR-0090), but these are catch-block fallbacks, not user-visible toasts. | **DEFER**. The errors thrown from `queryFn` already pass through `toAppError` (line 135). The `meta.errorHandler` only runs for non-thrown query meta failures (rare). Replacing with `reportError` would couple `packages/hooks` to `@/lib/observability` (apps-only). Acceptable as logged. |
| W3-3 | P3 | `packages/hooks/src/use-profile.ts:99` | `useProfile` uses `staleTime: CACHE_TIERS.STABLE` (5 min). Realtime broadcast invalidates on change, so STABLE is fine; but if a fork drops realtime, the profile can stay stale for 5 min after a server-side change (e.g., role flip via admin RPC). | **FLAG (P3)**. Document tradeoff in standard `react-query/cache-tiers` or in the hook header. Not worth a code change today: realtime broadcast covers it (`useRealtimeProfile` line 51 broadcasts `profile_updated`). |
| W3-4 | P3 | `packages/hooks/src/use-notifications.ts:294, 346` | `onSettled` invalidates ALL `notificationKeys.all` (list + unreadCount). Server already broadcasts `postgres_changes` events to the same queries (line 132). With both running, a `markRead` triggers a fetch from `onSettled` and another from the realtime listener within milliseconds. | **DEFER**. React Query dedupes overlapping in-flight queries; the second invalidate is a no-op. Removing `onSettled` would break the local-dev path where realtime drops (graceful degrade per line 142-144 comment). Not worth the risk. |
| W3-5 | P3 | `packages/hooks/src/use-legal-pages.ts:64-72` | `toLegalPage` maps a `updated_by_name` field that the RPC's `get_all_legal_pages` may not return (it's returned by `upsert_legal_page` server-action path, per docstring lines 38-47). Cache mixes two shapes. | **FLAG (P3)**. Inspect `get_all_legal_pages` body to confirm it returns `updated_by_name`. If not, mark the field optional in `LegalPageRaw` (already is via `?`) and accept that list reads return `undefined`. Editor reads from server-action response separately. Confirm-only; no code change unless mismatch found. |
| W3-6 | P3 | `packages/hooks/src/use-notification-flags.ts:60-67` | Hook filters DB keys against `NOTIFICATION_FLAG_KEYS` allowlist client-side: a fork that adds a new flag in SQL before TS sees defaults `false` instead of failing loudly. Comment claims "fail-open as true" but only DEFAULT_FLAGS supplies true; unknown keys are dropped. | **FLAG (P3)**. Comment in code (line 64) is slightly misleading. Behavior is "drop unknown keys, fall back to TS DEFAULT_FLAGS". This is safer than fail-open. Update the comment, not the logic. |
| W3-7 | P3 | `packages/hooks/src/use-realtime-channel.ts:80-88` | Dev-only silent-failure warning fires after 30s if no event seen. Channels like `legal-pages-updates` legitimately have no events for days. Warning will print on every page load in dev. | **DEFER**. Comment acknowledges the tradeoff (line 53-56). Local dev noise vs missing broadcast bug. Today's choice (warn) is correct for a template; surface in fork-guide. |

**Wave 3 verdict:** No P0/P1 findings in TS hooks. Architecture is well-thought-out:

- All read hooks for entity-style RPCs subscribe via `useRealtimeChannel` or postgres_changes; realtime is policy-mandated and respected.
- Auth-event handling (TOKEN_REFRESHED + SIGNED_OUT) is consistent across `useRealtimeChannel`, `useRealtimeProfile`, and `useRealtimeNotifications` (iter-6 lesson stuck).
- DTO mapping is uniform (snake_case raw -> camelCase DTO), no DB shapes leak to UI.
- Errors flow through `toAppError` (USER_FACING_MESSAGES allowlist, ADR-0090).
- Pagination envelopes match `supabase/response-envelope` for offset (`total/page/page_size/total_pages`) and cursor (`has_more/next_cursor`, with documented optional `total_count` extension).
- Mutations cache-bust correctly; optimistic updates roll back on error.
- Ref-counted realtime channel in `use-notifications.ts` is a sharp implementation detail that prevents the 60ms stale-subscription window.

## Wave 4: Indexes deep-scan

Targets: 14 tables in `public.*` plus storage policies. Method: read all 25 migrations, cross-reference FKs vs indexes, RLS predicates vs indexes, hot-query patterns vs ORDER BY support.

### Coverage summary

| Table | RLS predicate cols | FK cols | Hot-query cols | Status |
|---|---|---|---|---|
| `analytics_events` | user_id (admin gate) | user_id | event_name, (user_id, created_at) | OK |
| `app_settings` | is_admin / is_public | created_by, updated_by, deleted_by | key (UNIQUE), key_pattern | OK |
| `audit_logs` | is_admin | user_id | (created_at DESC, id DESC), GIN action/entity_id/entity_type, (user_id, created_at), (entity_type, entity_id) | OK |
| `email_logs` | is_admin | (none) | (template, status), provider_id partial | OK |
| `integration_logs` | is_admin | (none) | (service, created_at) | OK |
| `legal_pages` | is_published, deleted_at | created_by, updated_by, deleted_by | slug (UNIQUE) | OK |
| `notifications` | user_id, is_admin | user_id, created_by, updated_by | (user_id, created_at DESC), (user_id, is_read) partial | OK |
| `organizations` | id = my_org_id | created_by, updated_by, deleted_by | id (PK) | OK |
| `profiles` | id, organization_id | id, organization_id, +4 actor FKs | (organization_id), (organization_id, org_role), email UNIQUE, GIN x3 unaccent | OK |
| `push_tokens` | user_id | user_id | user_id, token, (user_id, token) UNIQUE | OK |
| `stripe_webhook_events` | (none, REVOKE) | (none) | stripe_event_id UNIQUE, (event_type, processed_at DESC) | OK |
| `system_logs` | is_admin | (none) | created_at, level | OK |
| `user_activity` | is_admin | user_id PK | PK only (HOT design) | OK |
| `user_consents` | user_id | user_id, created_by | user_id, (user_id, document_type, created_at DESC) | OK |
| `user_files` | user_id | user_id, created_by, updated_by, deleted_by | (user_id), (entity_type, entity_id) partial, (created_at) partial unconfirmed | OK |

### Findings

| # | Sev | Table.col | Issue | Recommendation |
|---|-----|-----------|-------|----------------|
| W4-1 | P1 | `delete_stale_push_tokens` (RPC body, baseline:724-727) | Same NULL fail-open role gate as the pre-Wave-1B `get_push_tokens_for_users`. `IF role IS NOT NULL AND role NOT IN (allowlist)` opens when `role IS NULL`. Also keeps `'none'` in allowlist (Wave 1B removed it from the sibling). Flagged explicitly in the Wave 1B commit message as deferred. | **FIX** (Wave 3 commit). Invert to positive allowlist: `IF role IS NULL OR role NOT IN ('service_role', 'supabase_admin', 'postgres') THEN RAISE`. Drop `'none'`. Migration follows the 20260518045919 pattern. PostgREST cannot set role today (defense-in-depth), but the function must defend itself per Wave 1B precedent. |
| W4-2 | P2 | `notifications.created_by`, `notifications.updated_by` | FK to `auth.users(id)` ON DELETE SET NULL (added iter-5). No index on these columns. When an auth user is deleted, Postgres seq-scans notifications to clear FK pointers. Today `notifications` is small (per user_id-scoped reads), but cascade cost grows linearly with row count. | **FLAG (P2)**. Add `CREATE INDEX ON notifications(created_by)` and `(updated_by)` only when audit user deletes start triggering measurable lag. The auth-deletion path is rare today; not worth pre-indexing per YAGNI. Re-evaluate when notifications crosses ~100k rows. |
| W4-3 | P2 | `user_files.created_by`, `user_files.updated_by`, `user_files.deleted_by` | Same as W4-2. FKs to `auth.users(id)` ON DELETE SET NULL with no index on the FK column. Cascade scan cost on user delete. | **FLAG (P2)**. Same deferral logic. Re-evaluate when user_files grows. |
| W4-4 | P3 | `user_consents.created_by` | FK to `auth.users(id)` ON DELETE SET NULL with no index. Per GDPR comment (baseline:3223), table is append-only with no UPDATE/DELETE policies, so reverse-cascade is the only write path on user delete. | **FLAG (P3)**. Same deferral logic. Even smaller volume than W4-2/W4-3. |
| W4-5 | P3 | `legal_pages.{created_by,updated_by,deleted_by}` | FKs with no index. Table is bounded (2 rows: terms, privacy). | **DEFER**. Bounded cardinality; FK scan cost is constant. No action. |
| W4-6 | P3 | `organizations.{created_by,updated_by,deleted_by}` | FKs with no index. Multi-tenant table; expected to be low cardinality (one org per tenant in a B2B fork). | **DEFER**. Low expected cardinality. Document in fork-guide if forks expect >10k orgs. |
| W4-7 | P3 | `app_settings.{created_by,updated_by,deleted_by}` | FKs with no index. Bounded (configuration table). | **DEFER**. Bounded cardinality. |
| W4-8 | P3 | `profiles.{created_by,deactivated_by,deleted_by,updated_by}` | 4 FKs to `auth.users` without indexes. `idx_profiles_organization_id` exists; actor FKs do not. | **DEFER**. profiles rows usually have NULL actor (self-created via signup trigger). Reverse cascade on auth delete also cascades the `profiles.id` FK first via the CASCADE constraint on that PK link. The other FKs become NULL via SET NULL which is a seq scan, but auth deletes are rare and cascade hits low row counts. |
| W4-9 | P3 | `profiles.deleted_at`, `profiles.is_active` | RLS policies and RPC bodies repeatedly filter `WHERE deleted_at IS NULL AND is_active = true`. No partial index `... WHERE deleted_at IS NULL`. Today most profiles are non-deleted (selectivity low), so partial buys little. | **DEFER**. Selectivity is wrong for partial; full-table scan via PK + filter is already fast. Pareto YAGNI. |
| W4-10 | P3 | `notifications.read_at` | Column exists, never indexed; only `is_read` is used in the `(user_id, is_read) WHERE is_read=false` partial. `read_at` is returned in DTO but never filtered/sorted. | **DEFER**. Correct as-is; partial covers the only hot pattern (unread bell). |

### Cross-checked NOT flagged (good defenses already in place)

- All hot-query patterns have matching composite indexes. `(user_id, created_at DESC)` for notifications and audit_logs; `(created_at DESC, id DESC)` keyset for audit cursor; `(user_id, document_type, created_at DESC)` for consent lookup.
- `user_activity` deliberately has NO secondary index (HOT update preservation). Documented in migration header (20260511035408 lines 11-15) and on COMMENT. This is a real engineering decision, not an oversight.
- `idx_email_logs_provider_id WHERE provider_id IS NOT NULL` and `idx_user_files_unconfirmed WHERE is_confirmed = false` are correct partial indexes for sparse / status-bound queries.
- `idx_audit_logs_action_trgm`, `idx_audit_logs_entity_id_trgm`, `idx_audit_logs_entity_type_trgm` GIN indexes back the UNION-split search pattern in `get_admin_audit_logs` (avoids the multi-table ILIKE-OR seq-scan trap from `database/query-anti-patterns`).
- `idx_profiles_first_name_trgm` etc. use `immutable_unaccent()` wrapper for accent-insensitive ILIKE (standard `database/accent-insensitive-search`).
- All RLS predicate columns that branch on `auth.uid()` use the `(SELECT auth.uid())` per-query cache pattern. No row-by-row evaluation.

**Wave 4 verdict:** No P0 findings. One P1 actionable (W4-1, consistency with Wave 1B fix). The rest are P2/P3 FLAGs about FK-actor-column indexes that buy little today; defer until volume justifies. YAGNI applies.

## Summary

| Wave | P0 | P1 | P2 | P3 |
|---|---|---|---|---|
| W3 | 0 | 0 | 1 (defer) | 6 (defer/flag) |
| W4 | 0 | 1 | 3 (flag) | 7 (defer) |

### Top 3 FIX recommendations (ordered by ROI)

1. **W4-1 (P1): `delete_stale_push_tokens` NULL fail-open + 'none' allowlist.** Mirrors the already-applied Wave 1B fix on `get_push_tokens_for_users`. Symmetry has signal here (sibling functions, same threat model, same callers). One migration, ~10 lines, copy-paste of 20260518045919 pattern. ROI: high (closes the deferred Wave 1B item with proven precedent).

2. **None else worth a commit on this branch.** Every other finding either (a) is deferred per YAGNI, (b) needs measurement to justify, or (c) is a documentation tweak.

3. **(Out of scope for this branch but log for later):** when usage data is available, add `idx_notifications_created_by`, `idx_notifications_updated_by`, `idx_user_files_{created_by,updated_by,deleted_by}` for auth-user delete cascade performance.

### Block merge?

**No.** The branch (Waves 1A + 1B + 2 + 3 with W4-1 fix) is safe to merge to `dev`. W4-1 is high-ROI but not blocking; it can ship as a separate `chore(db-review): wave 3 fail-open delete_stale_push_tokens` commit or be deferred to a follow-up with a tracked DEBT entry.

### Note on standards/skill radar

No `[standard-radar]` or `[skill-radar]` block: the db-review skill caught every flagged item via existing rules; no gap surfaced this run.
