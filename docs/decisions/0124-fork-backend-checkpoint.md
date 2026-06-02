---
ID: ADR-0124
TITLE: Fork backend checkpoint + non-Supabase graceful degrade (/start-here)
AI_CONTEXT: Load when extending /start-here, adding real support for a non-Supabase backend (GCP/Convex), or asked why the fork onboarding chooses the backend at scaffold time instead of abstracting it behind a runtime adapter.
DEPENDENCIES:
  - docs/decisions/0107-setup-providers-v1-scope.md
  - docs/specs/fork-onboarding/spec.md
TECH: [supabase, nextjs]
---

# 0124. Fork backend checkpoint + non-Supabase graceful degrade (/start-here)

**Date:** 2026-06-01
**Status:** accepted

## Context and Problem Statement

A first-time forker had no single "start here": the template shipped the pieces (`create-project.sh`,
`/setup-providers`, fork docs) but the human had to orchestrate them mentally. Separately, the template
hardwires Supabase as the data layer, but a forker may want another backend (GCP, Convex). The question
for the new `/start-here` entry point: how does it handle the backend choice, and what happens when the
chosen backend is not Supabase?

Two decisions had to be locked so future threads do not re-debate them (OQ1, OQ2 in
`docs/specs/fork-onboarding/spec.md`).

## Decision

1. **Choose the backend at scaffold time, do NOT abstract it at runtime (OQ2).** `/start-here` asks the
   backend with an interactive question and records it as `.backend` in `.pareto/setup-state.json`. It is
   a NEW thin orchestrator skill that composes existing deep modules (`create-project.sh`, `pnpm dev:start`,
   `/setup-providers`, `/handoff`); it is not an extension of `/setup-providers` (which stays focused on
   remote provider wiring inside an already-created fork).

2. **Non-Supabase path: leave-in-place + warn + handoff, do NOT strip in v1 (OQ1).** For GCP/Convex/other,
   `/start-here` states the backend is not implemented yet, scaffolds the full working base anyway (so the
   forker gets a clean monorepo + design system + tooling), records the choice, and fires `/handoff` to a
   fresh planning thread to design that backend. The Supabase data layer is NOT auto-stripped.

## Alternatives Considered

**Runtime multi-backend adapter / seam.** Rejected. Research consensus (and the spec's Out of scope) is
that Supabase and Convex cannot be abstracted cheaply: their client models, auth, and realtime differ too
much for a thin seam. A speculative adapter is over-engineering for a choice made once per fork. Scaffold-time
selection is the correct altitude.

**Strip the Supabase layer for non-Supabase forks in v1.** Rejected for v1. Stripping is a larger,
reversible-later effort with real blast radius (auth, RLS, migrations, hooks all assume Supabase). Leaving
the base in place is the cheapest correct option: the forker has a working app to build on while the
`/handoff` thread plans the swap. Stripping can be added later without contradicting this ADR.

**Extend `/setup-providers` with a backend-choice front door instead of a new skill.** Rejected. The two
run at different moments (fork CREATION vs remote wiring inside an existing fork) and conflating them makes
both modules shallower. Separation keeps each deep.

## Consequences

**Positive:**

- One guided command for fork creation; the manual steps become a documented fallback.
- The backend choice is durable metadata (`.pareto/setup-state.json` `.backend`) that later threads and
  `/handoff` read, so a non-Supabase fork carries its intent forward.
- `/start-here` is template-only (`.claude/skills` is excluded from forks via `.templateignore`); it never
  rides the word "pareto" or template tooling into a fork.

**Negative:**

- A GCP/Convex forker gets a base wired for Supabase that they are told is not their backend. The `/handoff`
  thread owns the migration; v1 does not do it for them.
- `.backend` is a new key on the setup-providers state file; documented in that skill's schema so it is not
  an orphan field.

## References

- Spec: `docs/specs/fork-onboarding/spec.md` (OQ1/OQ2/OQ3)
- Plan: `agent-os/specs/fork-onboarding/plan.md`
- Skill: `.claude/skills/start-here/SKILL.md`
- State schema (the `.backend` key): `.claude/skills/setup-providers/SKILL.md`
- Sibling scope ADR: `docs/decisions/0107-setup-providers-v1-scope.md`

## Revisit triggers

Reopen (supersede with a new ADR, do not edit) when:

1. A non-Supabase backend (GCP or Convex) gets real first-class support in the template. Then the
   warn+handoff degrade for that backend is replaced by a real path, and the strip-vs-leave question
   is re-decided with that backend's reality in view.
2. A forker reports concrete friction from the un-stripped Supabase layer (e.g., the base does not boot
   without Supabase running) that stripping would have prevented.
3. The backend set grows enough that scaffold-time selection stops scaling (unlikely; selection is O(1)).
