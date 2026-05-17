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
| Code          | green  | 2026-05-17 (iter-3) | Phase 3 closed: full-review-loop scoped 7e29ba8..HEAD; 4 reviewers in parallel (code/security/mobile/performance) flagged 3 should-fix items that were actually stale-branch artifacts (iter-3 was 12 commits behind dev including PR #14 fixes); merged dev into iter-3 (commit 810abc1) resolves F1 cachePolicy, F2 lazy createClient, F3 admin guard isError. F4 (allowlist gap on avatar errors) ruled non-actionable by Phase 1A design. F5/F6 nits deferred. `pnpm test:critical` 36/36 green. | post iter-3 |
| Architecture  | green  | 2026-05-17 (iter-3) | Phase 2 audit verified `packages/` post-Mobile-Parity is deep (architecture-reviewer APPROVE, 0 shallow modules to deepen); entity-hook SSoT respected in 7 entities (0 violations). Separate `trees/deepen-storage` work continues for storage layer. | iter-3 Phase 3 review                   |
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
| 3    | 2026-05-17 | green       | Phase 1 closed: 1A auth-forms humanized (`handleError` SSoT + USER_FACING_MESSAGES allowlist hardening); 1B RPC user_files already shipped in Wave 2A (stale ledger entry); 1C rate limits tightened in `config.toml`. Phase 2 closed: architecture audit APPROVE (0 shallow modules in `packages/`, 0 SSoT violations across 7 entities). Phase 3 closed: full-review-loop 4 reviewers in parallel; 3 "should-fix" findings (F1/F2/F3) revealed iter-3 was 12 commits behind dev; merged dev into iter-3 (commit 810abc1) auto-resolved them by inheriting PR #14 fixes; F4 ruled non-actionable; smoke 36/36 green. Merged to dev as PR #10. |
| 4    | 2026-05-17 | converged   | Minimal surface: 1 Tier 1 commit (index `template-polish-discipline` standard, 4c6e71b). 0 Tier 2/3. 28 rules / 1274 lines (no growth). ADRs fresh (0090 latest). QA docs clean (3 files, none archivable). Terminal convergence maintained. |
| 5    | 2026-05-17 | converged   | 1 Tier 1 commit (226e8a1): indexed 2 orphan standards (`supabase/auth-hooks`, `global/entity-hook-ssot`). Recurring pattern: 3 iters in a row found orphan standards from focused PRs missing index.yml update. `deepen-storage` (29 commits) in-flight, primary trigger for iter-6. |
| 6    | 2026-05-17 | converged   | Audit-only. 0 Tier 1 (PR #17 covers orphan fix; no new surface since iter-5, same-session). Terminal convergence. Next trigger: `deepen-storage` merge. |

## Cross-references

- Operations log: `docs/qa/template-polish/progress.md`
- App health: `docs/product/app-snapshot.md` (Bugs + Tech Debt)
- Standard: `agent-os/standards/global/template-polish-discipline.md`
- Skill: `/polish-template`
