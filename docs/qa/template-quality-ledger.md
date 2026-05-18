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
| Code          | yellow | 2026-05-18 (iter-10) | iter-10 code-reviewer on `packages/storage/` (first formal review post deepen-storage merge): 4 should-fix (two-adapters drift on timeout policy + validation order, 3x envelope unwrap duplication, retry precondition strictness), 5 nits, 1 pre-existing. Tier 1 slop fix shipped (d92cc2b); T2-1..T2-4 + T2-14 logged in progress.md. | post iter-11 |
| Architecture  | green  | 2026-05-18 (iter-10) | iter-10 reviewers found 0 shallow modules in `packages/storage/`. The `client()` wrapper in avatar.ts was flagged as shallow but provides a type-seam under un-built worktrees; deepening tabled until type-annotation strategy is decided (T3-9). | post iter-11 |
| Security      | yellow | 2026-05-18 (iter-10) | iter-10 security-reviewer + db-reviewer on storage surface: 1 P2 (M1 — `confirm_user_file` doesn't validate entity_id ownership; theoretical for the template, real fork-safety landmine), 4 P3, 2 P1 (REVOKE EXECUTE FROM anon on 3 write RPCs; add user_files to realtime publication). Defense-in-depth: server-side magic-byte gap (T2-6 / T3-7). | post iter-11 |
| Docs (DAC)    | green  | 2026-05-18 (iter-10) | iter-D1 closed the docs cleanup; iter-10 added one in-root archive rescue (`security-findings.md` → `docs/security/findings-2026-05-17.md`). | post iter-11 |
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
| 10   | 2026-05-18 | 2 commits + 23 backlog | Catch-up after iter-8 incomplete + first formal review of `packages/storage/`. Rescued cherry-pick `33b2377` (security-findings archive). 4 reviewers in parallel (opus): 4 critical edge cases (timeout math, AbortSignal, orphan rows, envelope masking), 4 code should-fix, 1 P2 + 4 P3 security, 2 P1 + 4 P2 DB. Tier 1 shipped: slop label removal (d92cc2b). 14 T2 + 9 T3 logged in progress.md. Code: green→yellow. Security: green→yellow. |

## Cross-references

- Operations log: `docs/qa/template-polish/progress.md`
- App health: `docs/product/app-snapshot.md` (Bugs + Tech Debt)
- Standard: `agent-os/standards/global/template-polish-discipline.md`
- Skill: `/polish-template`
