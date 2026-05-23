# Git Workflow

Consistent branching, commits, and PRs keep the repo professional.

> **Analogía:** Como un sistema de correos — cada carta (commit) tiene remitente (tipo), asunto (mensaje corto), y contenido organizado. Si todos escriben igual, cualquiera puede leer el historial.

## Branch Naming

```
feat/user-authentication
fix/cart-total-calculation
chore/update-dependencies
refactor/payment-service
```

- Always lowercase, kebab-case
- Prefix matches commit type

## Conventional Commits

Format: `type(scope): imperative description` — scope optional but recommended.

| Type | Use for |
|------|---------|
| `feat` | New features or capabilities |
| `fix` | Bug fixes |
| `refactor` | Code changes that don't fix bugs or add features |
| `perf` | Performance improvements |
| `docs` | Documentation only |
| `test` | Adding or updating tests |
| `chore` | Dependencies, config, tooling |
| `style` | Formatting, whitespace (not CSS) |
| `build` | Build system or external dependencies |
| `ci` | CI/CD configuration |
| `revert` | Revert a previous commit |

- Imperative mood ("add" not "added"), < 72 chars, no period at end
- Body (optional): explain WHY, not WHAT. Wrap at 72 chars
- Use `/senior-commit` skill for automated generation

## Pull Request Format

```markdown
## Context
[Why this change? What problem does it solve?]

## Changes
**[Area 1]:**
- [Specific change with technical detail]

**[Area 2]:**
- [Specific change]

## Testing
1. [Step-by-step verification]
2. [Edge cases to test]

## Notes
- [Breaking changes, related PRs, deployment notes]
```

- Title < 70 characters
- Context explains WHY before WHAT
- Changes grouped by area (auth, db, frontend)
- Testing includes happy path + edge cases
- Use `/senior-pr` skill for automated generation

## Flow

```
feat/xxx ──PR──▶ dev ──PR──▶ main (production)
```

- `dev` = integration branch, always deployable to staging
- `main` = production, protected, requires PR approval
- Never commit directly to `main` or `dev`
- Delete feature branches after merge

## Worktree lifecycle (CRITICAL)

### Native Claude Code cleanup (auto, partial coverage)

Per Anthropic docs (code.claude.com/docs/en/worktrees), Claude Code auto-removes orphan worktrees at session start IF ALL these are true:
- No uncommitted changes
- No untracked files
- No unpushed commits
- Worktree is older than `cleanupPeriodDays` setting

**Commits ahead of base branch (dev/main) are NEVER auto-removed.** The native cleanup explicitly preserves work-bearing worktrees. This is the gap that the guardrails below close.

Configure `cleanupPeriodDays: 3` in `~/.claude/settings.json` to keep the orphan-empty sweep aggressive without losing in-progress work.

### Required guardrails (every project must implement)

1. **SessionStart hook** (`~/.claude/scripts/check-pending-worktrees.sh`): scans `~/code/*/` for worktrees with commits ahead of `dev`/`main` at every cold start. Surfaces a warning so the operator can run `/worktree-rescue`.
2. **`/session-end` Phase 0 gate**: refuses to close session if any worktree has commits ahead. Bypassed only via explicit `skip-session-end-gate` phrase.
3. **PreToolUse `git worktree remove` guard** (`~/.claude/hooks/worktree-remove-guard.sh`): blocks `git worktree remove` if target has commits ahead, unless `--force` is explicit. Forces user awareness before destructive removal.
4. **Post-merge cleanup step** (workflow, NOT git hook): after `gh pr merge ... -B dev` or local merge, the dispatcher (skill or main thread) MUST run `git worktree remove <path> && git branch -d <branch>`. Git has no `post-worktree-remove` hook; this is mandatory in `/ship-feature` and `/start-wave` cleanup phases.

### Non-interactive (`-p`) runs

Worktrees created in `-p` mode are NEVER cleaned by Claude's native sweep (per docs). Any CI/script that dispatches subagents with `isolation: worktree` in `-p` mode MUST run explicit teardown:

```bash
git worktree list --porcelain | awk '/^worktree /{print $2}' \
  | grep "trees/" | xargs -I{} git worktree remove --force {}
```

### Failure-path cleanup (dispatcher responsibility)

If a subagent crashes during bootstrap (before producing commits), the dispatcher MUST run best-effort teardown to prevent disk fillup. This is the OpenCode #14648 anti-pattern: every bootstrap failure leaks a directory in `.claude/worktrees/agent-*/` until the disk fills.

Pattern:

```bash
trap 'git worktree remove --force "$WT_PATH" 2>/dev/null; git branch -D "$BRANCH" 2>/dev/null' EXIT
```

### Post-implementation handoff (CRITICAL)

When a subagent with `isolation: worktree` returns successfully with commits, the dispatcher MUST do all of these before considering its turn complete:

1. Surface the worktree path + commit count in the user-facing summary
2. Recommend the merge path (`gh pr create -B dev -H <branch>` or local merge per project policy)
3. Rename UUID branches (`worktree-agent-<hash>`) to human-readable (`feat/<keyword>-<slug>`) BEFORE pushing
4. NEVER auto-`git worktree remove` if commits are unmerged

### Empirical incident (case study)

2026-05-19 Pareto session: 13 worktrees with 27 commits orphaned for 4 days. Cause: parallel subagents dispatched with `isolation: worktree`, each committed work, none surfaced their state. Native auto-cleanup left them alone (commits present). User only discovered them with an explicit "check worktrees" prompt 4 days later. By then, 9 of 13 conflicted with intervening `dev` merges. Recovery: `~/code/pareto/docs/qa/2026-05-23-worktree-rescue-inventory.md`. Backup tag: `backup/pattern-audit-2026-05-19-orig`.

The 4 guardrails above are direct responses to this incident's gaps.

## Cross-refs

- Standard SSoT: this file
- Rules: `~/.claude/rules/worktree-by-default.md`, `~/.claude/rules/worktree-pending-merge-radar.md`
- Skills: `/senior-commit`, `/senior-pr`, `/start-wave`, `/worktree-rescue`, `/session-end`, `/ship-feature`
- Hooks: `~/.claude/scripts/check-pending-worktrees.sh`, `~/.claude/hooks/worktree-remove-guard.sh`
- Anthropic docs: code.claude.com/docs/en/worktrees
