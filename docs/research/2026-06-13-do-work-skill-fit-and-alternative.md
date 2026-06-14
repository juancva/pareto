# `do-work` skill: stack fit + whether to update it or build an alternative

Status: research note (not a decision). For later analysis in Pareto.
Date: 2026-06-13.

## Context

`do-work` is a Matt Pocock agent skill (from the private `cohort-004` repo, installed
locally as `mattpocock-extras:do-work`). It executes a unit of work end-to-end:
plan -> implement -> validate (typecheck + tests) -> commit. It is **not** in Matt's
public repo (`github.com/mattpocock/skills`), and there is **no public skill that
replaces it** (the public set decomposes the same flow into `to-prd` / `to-issues` /
`tdd` / `review`, which you drive by hand).

`do-work` is distinct from `tdd`: `tdd` is just the red-green-refactor discipline (deep,
TS-flavored); `do-work` is the orchestrator that *uses* the TDD loop in its implement step.

## The problem to analyze

`do-work` has two hardcoded assumptions and one blind spot that matter for our stack:

1. **Hardcoded commands:** `pnpm run typecheck` and `pnpm run test`. Fine for Pareto
   (Next.js + Supabase, pnpm), breaks literally on a different runner or Dart/Flutter
   (`flutter analyze` / `flutter test`).
2. **Binary split:** "backend = TDD, frontend = implement directly, no TDD." Maps OK to
   Next.js server actions / Supabase Edge Functions / RPC (backend -> TDD) and React/Expo
   UI (frontend -> no TDD), but it is coarse.
3. **Blind spot (the real risk):** `do-work` knows nothing about our governance mandates
   (RLS INSERT/UPDATE parity, Realtime-by-default, `logError()` in every try/catch,
   server-side validation). It will implement + test + **commit** without checking any of
   them. Used alone on Supabase, it can ship code with missing RLS or no realtime and still
   pass typecheck + tests.

## Recommendation to evaluate (the actual ask)

Do not run `do-work` bare. Wrap it with a standards gate so the security/realtime rules
cannot slip through before the auto-commit:

- **Option A (cheapest): compose, do not fork.** Keep `do-work` as-is, but always run a
  review gate before trusting its commit: `mattpocock-extras:review` (Standards + Spec axes)
  and/or the personal `/standards` skill. `do-work` gives the flow; standards give the floor.
- **Option B: patch `do-work`.** Add a pre-commit checklist step that loads project
  standards (RLS parity, realtime, logError, server-side validation) and blocks the commit
  if unmet. Also make the validate commands configurable instead of hardcoded `pnpm`.
- **Option C: build a Pareto-native alternative** (`pareto-do-work` or similar): same
  plan -> implement -> validate -> commit flow, but with our commands, our backend/frontend
  conventions, and the governance checklist baked into the validate/commit gate. Highest
  effort, best fit, removes the blind spot by design.

Pareto-fit lean: the work concept is portable; the TS tooling and the missing governance
gate are the gaps. For Pareto specifically (Next.js + Supabase), Option A unblocks today;
Option B/C is the durable fix. Flutter is out of scope for `do-work` (Dart, different tooling).

## Pointers

- Inventory + when-to-use of all installed Matt skills: `~/.claude/docs/skills-de-matt.html`.
- Public repo: https://github.com/mattpocock/skills (no `cohort/`, no `do-work`).
- Governance rules this skill must respect: Pareto `CLAUDE.md` + `docs/decisions/0011-rls-strategy.md`,
  `0016-revoke-role-owner-only-parity.md` (RLS parity), and the realtime/logging mandates.

## Next step (for Juan, in Pareto)

Decide A vs B vs C. If B/C, the standards gate is the core deliverable: it is what turns a
generic orchestrator into a safe one for our stack.
