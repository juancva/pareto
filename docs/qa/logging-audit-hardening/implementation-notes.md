# Implementation Notes: logging-audit-hardening (Phase 4-6 thread)

Plan: ~/.claude/plans/fixing-logging-audit-subsystem-findings-happy-brook.md
Handoff: ~/.claude/plans/handoffs/handoff-logging-audit-hardening-phase4-5-6-20260531-193414.md
Started: 2026-05-31

## Phase 4 - Worktree logging-audit-hardening

### a11y restructure (4.1 + error state)
Kept `<AuditLogFilters>` mounted in ALL states (loading, error, empty); only the
table+pagination region swaps for skeleton/ErrorState. Handoff 4.1 only named the
loading case, but the same "filters unreachable" argument applies to the error
state, so I moved ErrorState inside the region too (one ternary). Trivial extra
scope, strictly more correct, no new code paths.

### 4.3 focus return mechanism
Added `triggerRowRef` (HTMLTableRowElement) captured from `e.currentTarget` on row
click/keydown; forwarded a new optional `onCloseAutoFocus` prop into the detail
Sheet's `SheetContent`. `e.preventDefault()` + `.focus()` returns focus to the row.
Chose passing a handler over a ref into the child so the child stays presentational.

### 4.4 pre blocks
Used `role="region"` + `aria-labelledby` (reusing the visible Before/After labels via
ids) + `tabIndex={0}`. role="region" makes each JSON block a labeled, keyboard-
scrollable landmark; two landmarks here is acceptable and matches the handoff's
"keyboard-scrollable region" wording.

### 4.5 --warning contrast (verify-first, measured)
MEASURED before touching: current light `--warning` oklch(0.75 0.183 76) used as
`text-warning` (badge.tsx warning variant + notification-list.tsx) gives 2.27:1 on
white and 2.10:1 on the `bg-warning/10` tint -> FAILS WCAG AA (normal text needs
4.5:1). Reviewer's "likely" confirmed real. Fix: darkened light-mode token to
oklch(0.52 0.13 76) -> 5.61:1 on white, 4.88:1 on the tint (passes AA with margin).
Dark mode left unchanged (already 7.22:1 / 10.35:1). VISIBLE side effect: the
`bg-warning` solid bar in password-strength-meter and the /10 badge tint render a
darker, slightly less saturated amber. Acceptable (more legible), but user-vetoable.

### Deferred
Live `/visual-qa` (3 viewports) deferred to Phase 6's full-review-loop pass (needs
running stack + admin auth + seeded audit rows). Code verified by tsc + lint.

## Phase 5-6 - Worktree logging-audit-hardening

### Page-size SSoT (Phase 5)
The UI intentionally wants 10 (canonical FIXED_ADMIN_TABLE_PAGE_SIZE). Single-sourced
the factory default + nuqs default to one exported const so RSC-prefetch and client
queryKeys cannot diverge. Left the RPC's DEFAULT 20 untouched (never reached: the app
always passes pageSize explicitly); recreating a 200-line RPC for a dead default = churn.

### P3-2 was a real security finding, not just a test (Phase 6)
Writing the P3-2 test revealed the `enforce_append_only` purge bypass was table-AGNOSTIC:
`DELETE FROM audit_logs` SUCCEEDED under `app.purge_context='true'`. The ADR-0122 KEEP
guarantee rested only on the discipline that purge_* fns never target those tables (a weak,
caller-dependent invariant). Fixed structurally: whitelisted the bypass to the 5 purgeable
tables. Expanded Phase 6 scope, but it is the correct fix (no weak solutions). Recorded in
the migration header + ADR-0123 context + CHANGELOG.

### Stale comment fixed forward, not in place
`get_email_delivery_status` COMMENT was stale (claimed authenticated GRANT, revoked by
20260531032538). Corrected via a new `COMMENT ON FUNCTION` in the Phase 6 migration rather
than editing the historical (immutable) migration file.

### Deferred to user (Phase 5 Tier 2 + visual)
email_logs dead columns, get_admin_audit_logs JSON round-trip, user_consents DPO RPC, the
--warning solid-fill visual check (password-strength-meter), and P1#4 (activatable-row
role="button" — pre-existing + cross-cutting across admin tables). Surfaced, not auto-done.
