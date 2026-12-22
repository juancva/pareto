# ADR-0099: Storage Janitor — Template Defaults to Documented Gap, Forks Implement

**Status:** Superseded: the template ships the cleanup job (added 2026-05-23, lost in the 2026-06-12 squash, restored 2026-12-22 by `20261222060000_restore_upload_cleanup_job.sql`)
**Date:** 2026-05-22
**Deciders:** juancva
**Tech:** supabase, storage, pg_cron

## Context

Slice 3 edge-cases review (S3-EC02) found that 5 comments in `supabase/functions/storage-create-upload-url/index.ts` and `supabase/functions/storage-delete-file/index.ts` reference a "janitor cron" that does not exist. The supporting partial index `idx_user_files_unconfirmed` was created (suggesting future intent), but no `pg_cron` job, RPC, or scheduler is wired.

Two distinct orphan paths exist:
1. **DB orphan**: `create_user_file` RPC creates an unconfirmed `user_files` row → client gets signed URL → upload never completes → row persists indefinitely as `is_confirmed = false`.
2. **Storage orphan**: `soft_delete_user_file` RPC marks the row deleted → caller deletes the underlying Storage object → object delete fails (network blip, permissions) → DB row marked deleted but blob persists in bucket.

Both scenarios produce orphans. The volume depends on user behavior + network reliability. For a template targeting many app types (SaaS, marketplaces, e-commerce, fintech), forks have wildly different requirements: a compliance-driven fork needs zero orphan tolerance; a hobby project tolerates weekly cleanup; a non-storage-heavy fork ignores it entirely.

The reviewer surfaced two acceptable resolutions:
- **(a)** Ship the janitor cron in the template (~1-2h work): `pg_cron` job invoking a cleanup function that deletes unconfirmed rows older than 24h + Storage objects from soft-deleted rows older than 7d.
- **(b)** Drop the cleanup comments and accept the leak as template default. Forks needing compliance ship their own cron.

This ADR records the choice and rationale.

## Decision

**Choose option (b): document the gap as DEBT-015 in app-snapshot, keep the partial index for future janitor implementation, and ship the template WITHOUT a default cron.**

Rationale:
1. **Forks decide retention policy, not the template.** GDPR forks need different cleanup windows than e-commerce forks. Shipping defaults imposes a policy decision on every fork; documenting the gap lets each fork choose.
2. **The leak is bounded by storage_path RLS + Storage policies.** Orphan blobs are not accessible to unauthorized users (UID-prefixed storage_path enforced by SEC-S2-002). Orphan DB rows are not queried by any feature today.
3. **Template-polish-discipline applies**: "ship cleanup when external signal exists (fork reports, audit findings, cost spike), not on speculation." No fork has reported the orphan problem.
4. **Partial index is cheap insurance** for the day a fork DOES implement the cron. The index already exists (`idx_user_files_unconfirmed`).

The 5 comments referencing the "janitor cron" are rewritten to reference DEBT-015 + this ADR + the implementation pattern (cron function template). Forks ready to implement get a copy-paste starting point.

## Alternatives considered

**Alternative 1: Ship the cron in the template (option a).** Pro: zero orphan policy out of the box. Con: imposes a 24h cleanup window on every fork. Forks needing 1h cleanup (high-volume e-commerce uploads) or 30d cleanup (legal/compliance retention) all rewrite. Net: more work for forks than (b).

**Alternative 2: Implement the cleanup as a manual admin RPC (no cron, callable on demand).** Mid-ground. Pro: every fork has the function ready to wire. Con: still imposes a function signature decision on every fork; some forks want batch + filter parameters this RPC won't have.

**Alternative 3: Implement nothing AND remove the comments AND the partial index.** Cleanest "template ships zero" approach. Con: removes the breadcrumb that helped reviewers find this gap. Loses the "future-day cron" affordance.

**Chosen (b): document + keep index + DEBT-015 entry + rewrite comments with implementation pattern.** Preserves the breadcrumb, doesn't impose policy, forks get a clear path.

## Consequences

- DEBT-015 entry in app-snapshot.md links here.
- Forks targeting compliance MUST take option (a) before launch; fork-guide includes a step for this.
- Template polish iters do NOT add the cron unless external signal (fork report, audit) emerges.
- Future ADR may supersede this if multiple forks independently report the orphan problem.

## Verification

```bash
grep -rn "janitor cron" supabase/functions/storage-*/index.ts
# Expected: 5 references, each now linking to DEBT-015 + ADR-0099 + implementation pattern comment

grep "DEBT-015" docs/product/app-snapshot.md
# Expected: 1 row in App Health Tech Debt table with severity "should-fix" and both resolution options documented
```

## Related

- Slice 3 codification-queue.md entry S3-EC02
- `docs/product/app-snapshot.md` DEBT-015 entry
- `agent-os/standards/supabase/storage-and-images.md` (general storage patterns)
- ADR-0080 (two-adapters drift — storage adapters live across packages/storage and supabase/functions)
- Partial index in squashed baseline: `idx_user_files_unconfirmed`
