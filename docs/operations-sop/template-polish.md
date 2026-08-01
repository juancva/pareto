---
TITLE: Template Polish Procedure
AI_CONTEXT: Load when running a polish iteration on this forkable template. Covers trigger conditions, the two required artifacts, and the inviolable cleanup order.
DEPENDENCIES: []
TECH: [global]
---

# Template Polish Procedure

Applies only when the project is a forkable boilerplate. Skip for app projects (use the feature development workflow instead).

**Detect boilerplate scope by ANY of:**
- AGENTS.md states "template" or "boilerplate" in Project Purpose
- `docs/product/template-*.md` files exist
- Project name contains "template", "boilerplate", or "starter"

---

## Two required artifacts (different roles, never merge)

```
docs/qa/template-polish/progress.md     # operations log (append-only)
docs/qa/template-quality-ledger.md      # state dashboard (updated per iter)
```

- `progress.md` answers "what did we DO?" — append-only per iteration
- `quality-ledger.md` answers "how is each dimension TODAY?" — updated in place

### Quality ledger format

Start with 5 core dimensions. Add extras only on real signal (YAGNI).

```markdown
| Dimension    | State  | Last review         | Pending items | Next review   |
|--------------|--------|---------------------|---------------|---------------|
| Code         | yellow | 2026-06-11 (iter-1) | ...           | post-iter-2   |
| Architecture | green  | ...                 | none          | ...           |
| Security     | red    | ...                 | BLOCKED: ...  | ...           |
| Docs (DAC)   | yellow | ...                 | ...           | ...           |
| Tests        | green  | ...                 | none          | ...           |
```

State colors: `green` = clean and current; `yellow` = known gaps tracked; `red` = blocks ship.

Optional extras (only with concrete signal): Design system, Performance, Mobile parity, Build/CI, Observability.

---

## Iteration cadence — trigger by signal, never by calendar

| Trigger | Why |
|---------|-----|
| New major feature merged + 1 week settled | Catch slop from a recent shipping push |
| `/template-readiness` score delta negative vs last run | Quality regressed; investigate |
| Fork reports an issue traceable to a pattern | Anti-pattern propagating; fix at template source |

Close an iteration when: Tier 1 queue is empty AND reflection says converged, OR diminishing returns (< 3 changes per pass).

**Severity floor gate:** if ALL findings in an iteration are `nice-to-have` (P3) with zero `critical` or `should-fix` (P1/P2), do NOT open a next iteration. Record findings in `progress.md` backlog column, mark iter as `closed: severity_floor`, and require a new external signal to re-open.

---

## Iteration order (inviolable)

```
0. Verify ledger premise (read-only, MANDATORY before any phase touches code)
1. Fix should-fix debt items
2. /improve-codebase-architecture (deepen shallow modules)
3. /full-review-loop scoped to recent diff
4. /deslop + /simplify + /find-dead-weight
5. /update-docs + sync template-capabilities.md
6. /template-readiness + smoke test (./smoke-test-post-deploy.md)
```

Cleanup (step 4) before fixing real debt (step 1) is noise. Correct patterns first; presentation second.

### Phase 0: verify ledger premise (MANDATORY, never skip)

The ledger and roadmap entries decay between iterations. A "should-fix" item may have already shipped in an unrelated PR. Planning a phase against a stale premise wastes the entire phase.

For every pending item the ledger surfaces, verify BEFORE writing the phase plan:

1. **Grep the symptom.** If the item says "5 direct Supabase calls bypass the entity hook", run `grep -rn "supabase.from(" apps/ packages/`. Zero hits = already closed; skip, update ledger.
2. **Check ADRs.** Search `docs/decisions/` for the entity or pattern. An ADR shipping the fix = item is stale.
3. **Check technical inventory.** `docs/architecture/technical-inventory/` — if the entity is registered at the SHIPPED tier the ledger says is missing, the ledger entry is stale.
4. **Check git log.** `git log --name-only --pretty=format: <fork-point>..HEAD | grep -l "<keyword>"`. If the work landed in a previous merge, the item is closed.
5. **Check the PM tool.** If the ledger row links a ticket ID and the ticket is Done/Closed/Cancelled, the row is stale even if grep, ADRs, inventory, and git log show nothing.

When Phase 0 finds the premise stale: update the ledger entry to `green` with a note pointing at the ADR/PR that closed it, log in `progress.md`, proceed to next phase.

---

## Out of scope (NOT polish)

- Net-new features (use the feature development workflow)
- Speculative refactors without signal
- Updates to `~/.claude/` configuration (separate concern)

---

## Rules

- Two artifacts are MANDATORY: `progress.md` + `quality-ledger.md`. Never merge them.
- Start the ledger with 5 dimensions. Adding more requires concrete signal.
- Trigger iterations by signal, not calendar.
- The iteration order is inviolable: fix real debt before any cosmetic work.
- Close an iteration on convergence OR diminishing returns, never on a calendar deadline.
- Skill reference: `/polish-template` (procedural execution), `/template-readiness` (audit)
