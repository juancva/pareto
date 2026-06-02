# Clarity Census Cleanup Plan — 2026-05-30

Ordered by severity. Tier 1 = auto-fixable (no behavior change, gated by `polish-template --clarity` Check 1b). Tier 2 = confirm before applying. Tier 3 = human design decision (handoff). Source: `report-2026-05-30.md`.

## Tier 1 (no behavior change)

- [ ] `apps/web/components/admin/admin-users-table.tsx` — reduce visible fan-out (18 imports): co-locate a barrel index for columns/search-params/dialogs. [proxy 2]
- [ ] `apps/web/components/admin/admin-audit-log-table.tsx` — barrel-re-export the 7 intra-project aliases (14 imports). [proxy 2]
- [ ] Inventory: remove the stale `20260519015130_squashed_baseline.sql` row from `docs/architecture/technical-inventory/` (file no longer exists).

## Tier 2 (refactor — confirm trade-off first)

- [ ] `apps/mobile/src/app/(app)/account.tsx` — lift the 8-useState + 4-useRef field-sync into a shared `useServerSyncedField`-style hook (the web flow already has one). Closes proxy 5 + proxy 7. Highest-value clarity fix in the repo.
- [ ] `apps/web/components/admin/edit-user-dialog.tsx` — extract `useEditUserForm` (11 useState). [proxy 5]
- [ ] `supabase/migrations/.../welcome_email_idempotency.sql` `log_email` — consider a single `jsonb` payload param or named-arg call convention (8 positional params). [proxy 3]
- [ ] Register the `apps/mobile/src/app/(app)/**` screens in the technical-inventory (drift). Prevents future mobile complexity from being invisible to inventory-driven review.

## Tier 3 (interface/architecture — handoff, do NOT auto-apply)

- [ ] `update_my_profile` (9-param dual null-keep semantics): run `/improve-codebase-architecture` on the profile-update RPC interface. Candidate redesign: a single `profile_patch jsonb` with explicit `null`-clears, or separate `set`/`clear` RPCs. Requires a grill (touches the profile write path; verify RLS + callers first). [proxy 3]

## Notes

- Auth/payment/RLS-functional code was NOT modified by the census (read-only analysis).
- Re-run resumable from `state.yml`; same `sweep_id` (2026-05-30) continues.
