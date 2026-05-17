# Template Quality Ledger

Cross-session state dashboard for the Pareto template. **SSoT** for "how is each dimension today?".

Sibling artifact: `docs/qa/template-polish/progress.md` (operations log per iter, append-only).

Standard: `agent-os/standards/global/template-polish-discipline.md`

> **How to use:**
> 1. Read this file at the start of any session touching template polish
> 2. Pick the dimension(s) with `red` or oldest `Last review`
> 3. Run `/polish-template` or targeted skill against that dimension
> 4. Update the row(s) at end of session

## State legend

- **green:** clean and current (reviewed within iter cadence, no known gaps)
- **yellow:** known gaps tracked but not blocking ship
- **red:** blocking issue, must address before fork-ready

## Core dimensions (5)

| Dimension     | State  | Last review         | Pending items                                                  | Next review trigger                     |
|---------------|--------|---------------------|----------------------------------------------------------------|-----------------------------------------|
| Code          | yellow | 2026-05-17 (iter-3) | Auth forms humanized (1A closed); pending /full-review since 7e29ba8 (Phase 3) | iter-3 Phase 3                          |
| Architecture  | yellow | 2026-05-14 (iter-2) | `packages/` deep-modules audit in-flight in `trees/deepen-storage` worktree    | post iter-3                             |
| Security      | green  | 2026-05-17          | Phase 1 closed: rate limiting tightened (1C); user_files RPC bypass already shipped in Wave 2A (ADR-0077); PKO-216 + PKO-217 stale, ready to close | iter-3 Phase 3 review                   |
| Docs (DAC)    | green  | 2026-05-17          | Sync template-capabilities + foundation post-Mobile-Parity     | iter-3 Phase 5                          |
| Tests         | yellow | 2026-05-17          | No E2E framework (PKO-15); body-size check Edge (perf P1). `pnpm test:critical` green (36/36) post Phase 1A | post iter-3                             |

## Optional dimensions (add only on signal)

Not tracked yet. Add a row when one of these accumulates concrete pending items:
- Design system
- Performance
- Mobile parity (currently tracked in app-snapshot PKO-278/279, watching for promotion)
- Build / CI
- Observability

## History

| Iter | Date       | Score delta | Highlights                                                                  |
|------|------------|-------------|-----------------------------------------------------------------------------|
| 1    | 2026-05-14 | -           | Rule trim (design-system 392 -> 167), 7 docs archived, navbar2 rename       |
| 2    | 2026-05-14 | converged   | Migration-playbook reconciliation, 2 archives, diminishing returns reached  |
| 3    | 2026-05-17 | green       | Phase 1 closed: 1A auth-forms humanized (useAuthForm + handleAuthError SSoT); 1B RPC user_files already shipped in Wave 2A (no work needed, stale ledger entry); 1C rate limits tightened in `config.toml`. Phase 2 (architecture deepening) in-flight in `trees/deepen-storage`. Phase 3 (review since 7e29ba8) next. |

## Cross-references

- Operations log: `docs/qa/template-polish/progress.md`
- App health: `docs/product/app-snapshot.md` (Bugs + Tech Debt)
- Standard: `agent-os/standards/global/template-polish-discipline.md`
- Skill: `/polish-template`
