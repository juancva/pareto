---
ID: ADR-0103
TITLE: Fork-light profile (archive non-foundational ADRs)
AI_CONTEXT: Load when forking Pareto, choosing a fork profile, or curating which ADRs ship with a new project.
DEPENDENCIES: [docs/decisions/0091-fork-time-index-yml-filtering.md]
TECH: [domain]
---

# 0103. Fork-light profile (archive non-foundational ADRs)

**Date:** 2026-05-23
**Status:** accepted

## Context and Problem Statement

`scripts/create-project.sh` clones Pareto including ~94 ADRs in `docs/decisions/`. New forkers reading the project assume every ADR is a decision they must adopt, when most document Pareto-as-product history (phase scoping, UI placement, feature roadmap). The volume is intimidating and causes two failure modes: (1) forkers skip reading ADRs entirely and re-derive decisions Pareto already made, or (2) forkers feel locked into Pareto's product evolution rather than treating the template as a stack.

Build-new (Brian Casel) reverse-engineering (research doc 2026-05-23) surfaced this as PH-05 (offer second profile) + DO-03 (filter ADRs to 5-10 foundational). The decision was escalated and resolved via `/decide-for-me` aggressive (2026-05-23): keep batteries-included as default, ship `fork-light` as a second profile.

## Considered Options

- **Option A (chosen): Separate script `create-project-light.sh` that wraps `create-project.sh` and archives non-foundational ADRs.** Foundational set lives in `scripts/fork-profiles/foundational-adrs.txt` (editable). Archived ADRs land in `docs/archive/fork-light-adrs-archive/` with an INDEX.md.
- **Option B (rejected): Single script with `--profile light` flag.** DRYer but less discoverable; users find separate scripts faster than flags.
- **Option C (rejected): Two separate templates (pareto-full + pareto-light).** Duplicates maintenance; profiles drift.
- **Option D (rejected): Filter standards too (not just ADRs).** Risk: rules reference standards via cross-refs; filtering breaks the rule graph. Standards stay intact in both profiles.

## Decision Outcome

Ship `scripts/create-project-light.sh` as a thin wrapper. Filter only ADRs, not standards or rules. Foundational set defaults to 11 ADRs covering architectural inviolables: logging primitives (0001, 0020, 0022), RLS (0011, 0072), security (0034, 0041), structural backbone (0059, 0062, 0088, 0089).

### Why

- Two scripts make the choice visible at the entry point (forkers see the menu).
- Wrapping (not duplicating) `create-project.sh` keeps the heavy lifting (port assignment, migration squash, git init) in one place.
- Filtering only ADRs avoids breaking cross-references; ADRs are end-leaf decisions, standards/rules are reference DAG nodes.
- Editable `foundational-adrs.txt` lets a fork curate its own set without forking the script.
- Archived (not deleted) ADRs preserve the history; forkers can promote one back if they hit the same decision.

### Consequences

**Positive:**

- New forkers can opt into a clean slate without losing the option to consult upstream decisions.
- The default stays batteries-included (no regression for forks that want full context).
- The foundational list is the explicit contract: "these are decisions every Pareto fork inherits".

**Negative:**

- Two scripts to maintain. Mitigated: light wraps full, so the light-specific surface is small (~80 LOC).
- Foundational list can rot if new ADRs land that should be foundational but no one updates the list. Mitigated: ADR template (`docs/decisions/README.md`) should add a checkbox "Is this foundational? If yes, add to `scripts/fork-profiles/foundational-adrs.txt`".

**Neutral:**

- The "Light" profile inherits the same standards, rules, agents, and migrations as Full; only the ADR set differs.
- The archive commit lands on BOTH `main` and `dev` (the wrapper cherry-picks to `main`), so the "ultra-clean forkable" branch convention (CLAUDE.md) holds for fork-light projects too. If the cherry-pick fails, the wrapper warns and leaves `main` at the upstream baseline (degraded but consistent).

## Validation

- `./scripts/create-project-light.sh test-light --no-github --no-squash` produces a project with 11 ADRs in `docs/decisions/` and ~83 in `docs/archive/fork-light-adrs-archive/`.
- The project's `pnpm install` and `pnpm dev:start` work (no code references archived ADRs by path).

## Cross-references

- Source: `docs/research/2026-05-23-build-new-reverse-engineering.md` PH-05 + DO-03
- Decision memory: `~/.claude/projects/-Users-juancamilovasquezardila-code-pareto/memory/escalate-decisions-build-new-2026-05-23.md`
- Handoff: `docs/research/2026-05-23-handoffs/09-fork-light-profile.md`
- Foundational list: `scripts/fork-profiles/foundational-adrs.txt`
- Script: `scripts/create-project-light.sh`
- Fork guide: `docs/fork-guide.md` (Choosing a Fork Profile section)
- Related: ADR-0091 (fork-time index.yml filtering) — same family of "fork hygiene" decisions.
