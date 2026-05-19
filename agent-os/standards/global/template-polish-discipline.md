---
name: template-polish-discipline
description: Forkable boilerplates must maintain quality across multiple polish iterations using two distinct tracking artifacts and a fixed cleanup order.
domain: global
tech: [global]
status: active
---

# Template Polish Discipline

Forkable boilerplates MUST track polish work with two distinct artifacts and follow a fixed cleanup order.
Mixing the artifacts or running cleanup before fixing real debt produces noise without signal.

> **Enforced by:** Product-Minded Staff Engineer

## Scope

Applies when the project is a forkable boilerplate. Detect by ANY of:
- CLAUDE.md states "template" or "boilerplate" in Project Purpose
- `docs/product/template-*.md` files exist
- Project name contains "template", "boilerplate", or "starter"

Skip for app projects: their cleanup belongs in `/full-review-loop`, not polish.

## Two Artifacts (different roles)

```text
GOOD: separated, each doc good at its job

docs/qa/template-polish/progress.md     # operations log (append-only)
docs/qa/template-quality-ledger.md      # state dashboard (updated per iter)
```

```text
BAD: one mega-doc trying to be both

docs/qa/template-polish.md
  - iter-1: changes... (operations)
  - dimensions: code yellow, security red... (state, buried)
  - iter-2: changes... (operations again, state stale below)
```

- `progress.md` answers "what did we DO?" (operations log, append-only)
- `quality-ledger.md` answers "how is each dimension TODAY?" (state dashboard)

## Quality Ledger Format

Start with 5 core dimensions. Add extras only on real signal (YAGNI).

```markdown
| Dimension    | State            | Last review         | Pending items | Next review   |
|--------------|------------------|---------------------|---------------|---------------|
| Code         | green/yellow/red | YYYY-MM-DD (iter-N) | ...           | post-iter-N+1 |
| Architecture | ...              | ...                 | ...           | ...           |
| Security     | ...              | ...                 | ...           | ...           |
| Docs (DAC)   | ...              | ...                 | ...           | ...           |
| Tests        | ...              | ...                 | ...           | ...           |
```

Optional extras (only with signal): Design system, Performance, Mobile parity, Build/CI, Observability.

State colors: green = clean & current; yellow = known gaps tracked; red = blocks ship.

## Iteration Cadence

Trigger an iter on SIGNAL, never on calendar:

| Trigger                                       | Why                                              |
|-----------------------------------------------|--------------------------------------------------|
| New major feature merged + 1 week settled     | Catch slop from a recent shipping push           |
| `/template-readiness` delta negative vs last  | Quality regressed; investigate                   |
| Fork reports an issue traceable to a pattern  | Anti-pattern propagating; fix at template source |

Close an iter when: Tier 1 queue empty AND `/polish-template` reflection says converged, OR diminishing returns (<3 changes per pass).

**Severity floor gate:** if ALL findings in an iter are `nice-to-have` (P3) with zero `critical` or `should-fix` (P1/P2), do NOT open a next iter. Record findings in `progress.md` backlog column, mark iter as `closed: severity_floor`, and require a new external signal to re-open. Running another iter against only P3 findings is churn by definition.

## Order Within an Iter (inviolable)

```text
GOOD: fix real issues first

0. Verify ledger premise (read-only, MANDATORY before any phase touches code)
1. Fix should-fix debt items
2. /improve-codebase-architecture (deepen shallow modules)
3. /full-review-loop scoped to recent diff
4. /deslop + /simplify + /find-dead-weight
5. /update-docs + sync template-capabilities.md
6. /template-readiness + /smoke-test
```

### Phase 0: verify ledger premise (MANDATORY)

The Quality Ledger and roadmap entries decay between iters. A "should-fix" item the ledger flagged may have already shipped in an unrelated PR (cross-cutting work closes neighboring debt as a side effect). Planning a phase against a stale premise wastes the entire phase.

For every pending item the ledger / roadmap surfaces, run a quick verification BEFORE writing the phase plan:

1. **Grep the symptom.** If the item says "5 `.from('user_files')` calls bypass RLS", run `grep -rn "from('user_files')" apps/ packages/`. Zero hits = item already closed; skip the phase, update the ledger.
2. **Check ADRs.** Search `docs/decisions/` for the entity / pattern named in the item. If an ADR shipped the fix, the item is stale.
3. **Check `template-capabilities.md` or technical inventory.** If the entity is registered with the SHIPPED tier the ledger says is missing, the ledger entry is stale.
4. **Check git log** for keywords (`grep -l "<keyword>" $(git log --name-only --pretty=format: <fork-point>..HEAD)`). If the work landed in a previous merge, the item is closed.
5. **Check the PM tool for already-closed tickets** (Linear / ClickUp / Jira / GitHub Issues). If the ledger row links a ticket ID (e.g., `PKO-216`) AND the ticket is `Done` / `Closed` / `Cancelled`, the row is stale even if grep, ADRs, inventory, and git log all show nothing. Failure mode discovered iter-3 (2026-05-19): the actual closure path was a PM status change, not a code-visible artifact. Use the PM MCP (e.g., `linear-personal:get_issue`) for the canonical truth.

When Phase 0 finds the premise stale: update the ledger entry to `green` with a note pointing at the ADR / PR that closed it, log the finding in `progress.md`, and proceed to the next phase. Do NOT skip Phase 0 to save time. A 5-minute verify pass prevents hours of mis-targeted work, and the failure mode is silent (no error, just churn).

```text
BAD: cleanup before debt fix

1. /deslop
2. /find-dead-weight
3. /simplify
4. (now fix the auth bug) -- the slop you just cleaned may come from this bug
```

Cleanup before fixing real debt is noise. Code-as-Context means correct patterns first, presentation second.

## Out of Scope (NOT polish)

- Net-new features (use feature workflow)
- Speculative refactors without signal (anti-churn: require burden of proof)
- Updates to `~/.claude/` ecosystem (separate concern from template content)

## Rules

- Two artifacts are MANDATORY: `progress.md` + `quality-ledger.md`. Never merge them.
- Start the ledger with 5 dimensions. Adding more requires concrete signal.
- Trigger iters by signal, not by calendar.
- Order is inviolable: fix real debt before any cosmetic work.
- Close an iter on convergence OR diminishing returns; never on calendar deadline.
- See also: `software-fundamentals.md` for F3 (deep modules) and F6 (AI verbosity) that polish enforces.
- See also: `feature-development-workflow.md` for the full pre-merge gate (complementary).
- See also: skill `/polish-template` for the procedural execution.
