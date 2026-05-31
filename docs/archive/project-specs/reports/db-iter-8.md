# DB Review (iter-8)

**Reviewer:** Database Principal
**Worktree:** `trees/security-iter-8` (HEAD = `ca8ff54`, no commits beyond baseline)
**Scope:** all 23 migrations under `supabase/migrations/`. No new migrations since iter-7's 108-file scope.
**Companion reviewers (parallel):** security-reviewer, edge-cases-reviewer.

## Verdict

**Approve.**

Iter-7 closed the migration-layer P0/P1 items (push_tokens FORCE, get_push_tokens_for_users role gate, per-column protect_profile_fields allowlist, avatars bucket policy, legal_pages actor_id hardening, anon REVOKE on profile RPCs). Iter-8 found no new database-layer regressions. The focus-area sweep (broadcast triggers DELETE coverage, GUC scope, rate-limit race, FORCE asymmetry) confirms all four are correctly designed or covered by ADR-0092.

Counts: 0 Critical, 0 Should-fix, 3 Nit.

## Findings

### Critical
None.

### Should-fix
None.

### Nit

#### NIT-1. `touch_user_activity` race window is benign but worth a comment
- **File:** `supabase/migrations/20260511035408_user_activity_tracking.sql:82-86`
- **Description:** The "1/min" throttle is enforced via `ON CONFLICT (user_id) DO UPDATE ... WHERE public.user_activity.last_active_at < now() - interval '1 minute'`. Two concurrent calls in the same ms can both observe `last_active_at < now() - 1 minute` and both run the UPDATE. PG resolves this by serializing the row lock acquired by `ON CONFLICT`: the first txn updates `last_active_at = now()`, the second re-checks the WHERE against the locked row's new value, sees `last_active_at >= now() - 1 minute`, and the WHERE filters it out (no-op). So the race is self-correcting and the per-row write fans down to 1.
- **Why it matters:** behavior is correct; this is purely a documentation gap. A future contributor who reads only the function body could think two writes/min are possible during a race and add a defensive advisory lock that would actually hurt the HOT-update design described in the table COMMENT.
- **Proposed fix:** add one line to the existing function COMMENT or as a `--` comment above the `ON CONFLICT`: `-- The WHERE re-evaluates against the locked row post-update, so concurrent racers collapse to a single write per minute without an advisory lock.`

#### NIT-2. Audit-by-FK columns are unindexed (template, low blast radius)
- **Files:** `supabase/migrations/20260505135208_squashed_baseline.sql` (FK declarations at lines 3533-3663; index declarations at 3352-3464).
- **Description:** Every `created_by`, `updated_by`, `deleted_by`, `deactivated_by` FK column references `auth.users(id)` but has no supporting index. PostgreSQL does not auto-create FK indexes; without them, a `DELETE FROM auth.users WHERE id = X` triggers a sequential scan on every FK-bearing table to enforce `ON DELETE SET NULL`. Tables affected: `app_settings`, `legal_pages`, `notifications`, `organizations`, `profiles`, `user_consents`, `user_files`.
- **Why it matters:** for the current auth-only template (zero rows in most tables) the cost is unmeasurable. Forks that grow to 100k+ rows and start hard-deleting users will see lock escalation. Per `dev-principles.md` §6 measurable-cost rule, this is a P3 because no hot path queries by `created_by/updated_by` today.
- **Proposed fix (defer to fork-time):** when a fork exceeds 10k rows in any FK-bearing table, add `CREATE INDEX ON {t}(created_by) WHERE created_by IS NOT NULL;` partial indexes (mirrors the existing `idx_email_logs_provider_id` partial pattern). Do NOT pre-create them in the template: YAGNI for the auth-only baseline.

#### NIT-3. `broadcast_audit_log_insert` payload is minimal but consumer-facing (no PII)
- **File:** `supabase/migrations/20260515225949_realtime_admin_topics_acl.sql:75-94`
- **Description:** The trigger fires AFTER INSERT on `audit_logs` and broadcasts `{event, id, updated_at}` on the `admin-audit-logs-updates` private topic. Topic ACL gates subscribers via `realtime.messages` SELECT policy = `is_admin()`. The payload itself carries only the row id and a timestamp; the actual audit row content is fetched by the admin client via the audit list RPC, which has its own RLS. This is the correct broadcast-then-fetch pattern.
- **Why it matters:** this is not a finding. Calling it out so iter-9 does not re-flag it as "broadcast leaks audit data". It does not. The 5-broadcast-triggers + admin topic ACL stack documented in iter-7 holds.
- **Proposed action:** none. Optional: add a one-line code comment near `realtime.send(...)` calling out the broadcast-then-fetch design (`-- Broadcast carries only id+timestamp. Admins refetch row via list_audit_logs RPC, which re-enforces is_admin() RLS.`) to short-circuit future review cycles.

## Focus-area sweep results

| Focus area | Result |
|---|---|
| New migrations since baseline `ca8ff54` | None. All 23 migrations were in iter-7's scope. |
| Broadcast triggers DELETE coverage | 5 triggers checked. `broadcast_admin_users_change` fires on INSERT/DELETE/UPDATE OF cols, returns `COALESCE(NEW, OLD)`, payload has no NEW.* refs (safe on DELETE). `broadcast_legal_pages_change` same shape (safe). `broadcast_app_settings_change` fires UPDATE-only (no DELETE coverage gap because `app_settings` is upsert-only by design). `broadcast_audit_log_insert` is INSERT-only (audit log is append-only). `broadcast_profile_change` fires UPDATE-only (profile DELETE cascades from `auth.users`, broadcast intentionally skipped: client disconnects on session loss). No orphan-event risk. |
| `touch_user_activity` 1/min rate-limit race | Self-correcting per NIT-1. The `WHERE last_active_at < now() - interval '1 minute'` in the ON CONFLICT branch re-evaluates against the locked row, so concurrent racers collapse to one write. |
| `protect_profile_fields` GUC scope (SET LOCAL vs SET SESSION) | All `set_config('app.bypass_columns', ..., true)` and `set_config('app.bypass_trigger', ..., true)` calls use third-arg `true` = `is_local`, equivalent to `SET LOCAL`. Verified across 16 call sites in 7 migrations. Bypass cannot leak across transactions, and any uncaught exception inside the SECURITY DEFINER function auto-rolls back the GUC (function exits without reaching the cleanup `set_config(..., '')`, but the transaction-local scope means the GUC dies on commit/rollback). Cross-function GUC drift (function A sets, function B inherits) is impossible in this design because callees explicitly re-set/clear the GUC for their own scope. |
| FORCE RLS coverage | `user_activity` and `legal_pages` intentionally without FORCE per ADR-0092. All other 13 user-data tables have FORCE. Not re-flagged. |
| ADR-0090 / 0092 / iter-7 P3 closures | Not re-litigated. |

## Migrations checked + clean

| Migration | Status |
|---|---|
| 20260505135208_squashed_baseline.sql | Clean (iter-7 reviewed). Broadcast triggers and FK-index gap captured in NIT-2/NIT-3. |
| 20260507154906_remove_onboarding_wizard_feature.sql | Clean. |
| 20260508003322_revoke_anon_from_profile_rpcs.sql | Clean (iter-7). |
| 20260508120000_admin_settings_cleanup.sql | Clean. |
| 20260508130000_drop_deactivate_my_account.sql | Clean. |
| 20260510185920_harden_upsert_legal_page_actor_id.sql | Clean (iter-7). |
| 20260510193122_add_theme_preference_to_profiles.sql | Clean. |
| 20260510193143_extend_profile_rpcs_theme.sql | Clean. |
| 20260510214510_admin_update_user_profile_and_avatar_storage_rls.sql | Clean. `set_config(..., true)` scope verified. |
| 20260510221902_admin_edit_user_realtime_and_audit.sql | Clean. |
| 20260510222619_idempotent_deactivate_reactivate.sql | Clean. GUC scope OK. |
| 20260511024030_reorder_deactivate_user_last_admin_check.sql | Clean. |
| 20260511035408_user_activity_tracking.sql | Clean modulo NIT-1 (race comment) and ADR-0092 (no FORCE, intentional). |
| 20260511043402_create_avatars_bucket.sql | Clean. |
| 20260511044515_avatars_bucket_public.sql | Clean (iter-7). |
| 20260513050708_admin_rpcs_expose_updated_at_for_avatar_cache_bust.sql | Clean. |
| 20260514040329_realtime_profile_topic_acl_and_admin_update_post_check.sql | Clean. |
| 20260515225949_realtime_admin_topics_acl.sql | Clean. All 4 broadcast functions hardened to `private=true` + admin topic RLS. |
| 20260516195038_narrow_protect_profile_fields_bypass.sql | Clean (iter-7). Per-column allowlist correct. GUC scope OK. |
| 20260516221731_narrow_profile_topic_policy_close_or_widening.sql | Clean. |
| 20260517163000_security_hardening_iter_5.sql | Clean (iter-7). `push_tokens` FORCE. |
| 20260517163827_storage_entity_type_allowlist_in_rpc.sql | Clean. |
| 20260518004403_harden_get_push_tokens_for_users.sql | Clean (iter-7). Role gate inside SECURITY DEFINER body. |
