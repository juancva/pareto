# Implementation Notes: fork-onboarding

Plan: agent-os/specs/fork-onboarding/plan.md
Spec: docs/specs/fork-onboarding/spec.md
Started: 2026-05-31

## Design decisions

### Phase 1 - branch instead of worktree
Chose a `feat/fork-onboarding` branch in the main repo over a separate git worktree (the plan
declared `isolation: worktree`). Reason: the Gap 1 fix was already uncommitted on `dev`, plus
unrelated pre-existing working-tree changes (AGENTS.md, change-password-dialog.tsx, etc.) from
before this session. A fresh worktree starts from HEAD and would orphan that uncommitted work;
`checkout -b` carries it onto the branch where only my files get staged. Also avoids a 3rd
node_modules at 93% disk. Sequential single-session plan, so no parallelism benefit lost.

## Deviations

## Tradeoffs

## Open questions
