# ADR-0095: Re-Squash Migration Baseline to Absorb Forward Security + Drop Migrations

**Status:** Accepted
**Date:** 2026-05-18
**Deciders:** juancva
**Tech:** supabase, database

## Context

After the first migration squash on 2026-05-18 (commit `d22af9f`, producing `20260518185121_squashed_baseline.sql`), 2 forward migrations were added on top of the baseline within the same day:

1. `20260518195330_security_p0_close_open_grants_and_realtime_acl.sql` — closes 2 P0 grants on `create_notification` and `log_analytics_event` (anon/authenticated had GRANT ALL with no role gate; phishing + analytics poisoning vector). Adds `assert_internal_role(p_allow_direct => true)` gate, REVOKE from PUBLIC/anon/authenticated, and restores 2 missing SELECT policies on `realtime.messages` for private broadcasts.
2. `20260518221649_drop_dead_logging_features.sql` — drops `stripe_webhook_events` table + `check_and_record_webhook_event()` RPC + the `supabase/functions/_examples/stripe-webhook/` scaffold (ADR-0094).

The 3-file shape was correct for live development but created a structural problem for forks. A fork that introspects the baseline alone (or rolls back to it for any reason) sees a schema with the P0 holes open. The window is brief but real, and the template explicitly markets a clean clone as the value prop. DEBT-015 was filed to track the re-squash.

## Decision

Re-squash the 3 files into a single `20260519015130_squashed_baseline.sql` (timestamp posterior to all 3 to preserve git history ordering). The new baseline:

- Carries the secured versions of `create_notification` and `log_analytics_event` (gate + REVOKE + service_role-only GRANT).
- Includes the 2 `realtime.messages` SELECT policies inline (after the storage policies, before `RESET search_path`).
- Has the `stripe_webhook_events` table + RPC + index + RLS + grants removed entirely.
- Preserves the `RESET search_path;` final statement from the prior squash (workaround for `pg_dump` setting session-level `search_path = ''`).

Procedure used (in-place edit, not re-dump):

1. `pnpm supabase:reset` to confirm the 3 files apply cleanly.
2. Copy `20260518185121_squashed_baseline.sql` to `20260519015130_squashed_baseline.sql`.
3. Apply the function-body changes from `20260518195330` in-place (function bodies, grants block).
4. Remove the `stripe_webhook_events` table block, `check_and_record_webhook_event` function block, indexes, RLS row, and grants.
5. Append the realtime policies block before `RESET search_path;`.
6. Delete the 3 old files.
7. `pnpm supabase:reset` again to verify the single baseline applies clean.
8. `pnpm test:pr` (514 tests pass) + `pnpm typecheck` + `pnpm build`.

The in-place approach was chosen over a fresh `supabase db dump` because the dump output excludes storage schema policies and extension setup, both of which the prior squash had hand-curated. Re-dumping would have lost the manual `RESET search_path` and required reconstructing the extension prelude.

## Consequences

### Positive

- Forks clone a single canonical baseline file with no insecure-schema window.
- DEBT-015 closed.
- Future re-squashes have a documented procedure: in-place edit, not re-dump.

### Negative

- Loses the audit trail of "when did the P0 fix land" inside `supabase/migrations/`. CHANGELOG entry + this ADR carry that history.
- Manual in-place edits are more error-prone than a fresh dump. Mitigated by full `pnpm test:pr` + `pnpm build` + `pnpm supabase:reset` verification post-edit.

### Neutral

- `docs/database/supabase-foundation.md` Migration files list collapses 3 entries into 1.
- `docs/architecture/technical-inventory/db-functions.md` updates `create_notification` + `log_analytics_event` source migration to the new timestamp.
- Test `tests/unit/settings/notification-flag-consistency.test.ts` `MIGRATION_PATH` constant updated to point to the new baseline.

## Alternatives Considered

1. **Fresh `supabase db dump --local --schema public --schema storage`.** Rejected: the dump's extension and storage handling differs from the curated prior baseline (CREATE TYPE collisions on storage.buckettype, missing extensions in `extensions` schema prelude, no `RESET search_path` workaround).
2. **`supabase migration squash` CLI command.** Rejected: it renames to the first migration's timestamp, not a posterior one; would have kept `20260518185121` and lost the visible "re-squash" marker in git.
3. **Leave the 3 files as-is and document the gotcha.** Rejected: the template's value prop is a clean clone. A documented gotcha is not the same as a fix.

## References

- DEBT-015 (was tracked in `docs/product/app-snapshot.md`, removed in this commit).
- Prior squash: commit `d22af9f` (chore(db): squash migrations into single baseline).
- ADR-0094: drops `stripe_webhook_events` + `check_and_record_webhook_event` + AI usage logs.
- Standard: `agent-os/standards/database/migration-safety.md`.
- Standard: `agent-os/standards/database/function-security.md`.
- Pre-manual-test gate report that surfaced the P0 grants: `docs/qa/2026-05-18-pre-manual-test-gate.md`.
