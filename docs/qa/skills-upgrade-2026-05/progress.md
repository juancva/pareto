# Skills Upgrade Progress (2026-05)

**Source plan:** `~/.claude/plans/y-s-a-tus-declarative-lovelace.md`

**Goal:** Close the 12 gaps detected in the 2026-05-14 holistic Pareto audit by creating 7 new standards + upgrading 3 skills (`polish-template`, `improve-codebase-architecture`, `code-review`) + propagating cross-refs.

**Repos involved:**
- `~/.claude/` (user-level): 7 standards + 3 skill edits + cross-refs to user-level CLAUDE.md and rules. Branch `main`, direct commits.
- `/code/pareto/` (project): cross-refs to project CLAUDE.md, eventual PR `feat/skills-upgrade-2026-05`.

## Checklist

### Phase 0: Pre-flight
- [x] Commit ecosystem WIP state (~/.claude commit `ac1d65f`).
- [x] Validate user-level vs project-level standards location -> user-level (`~/.claude/agent-os/standards/`).
- [x] Create dirs: `supabase/`, `frontend/` under `~/.claude/agent-os/standards/`.
- [x] Create this `progress.md`.
- [x] Validate S6 overlap vs `template-readiness` skill (no overlap, template-readiness checks env files only).

### Phase 1: Standards (7 standards, ~/.claude/agent-os/standards/)
- [x] S1 `supabase/realtime-broadcast-hardening.md`
- [x] S2 `frontend/nextjs-image-priority.md`
- [x] S3 `frontend/heavy-deps-lazy-import.md`
- [x] S4 `global/feature-gate-as-adr.md`
- [x] S5 `global/sibling-drift.md`
- [x] S6 `global/vendor-placeholder-strings.md`
- [x] S7 `global/dev-vs-prod-config-split.md`

### Phase 2: polish-template
- [ ] P-1 vendor placeholder check (Tier 1)
- [ ] P-2 first marketing Image priority (Tier 1)
- [ ] P-3 config.toml dev defaults check (Tier 2)
- [ ] P-4 sibling-drift in realtime broadcasts (Tier 2)
- [ ] P-5 stale worktree post-run (Tier 2, pre-flight)
- [ ] Cross-ref S2 in code-review Step 5.5
- [ ] Cross-ref S6 in template-readiness (post-overlap-check)

### Phase 3: improve-codebase-architecture
- [ ] A-1 cross-platform purity in universal packages (DEEPENING.md)
- [ ] A-2 sibling families (DEEPENING.md)
- [ ] A-3 hypothetical seam documented as ADR (DEEPENING.md)
- [ ] LANGUAGE.md +2 glossary entries (sibling family, hypothetical seam)
- [ ] Cross-ref S4 in plan-review-loop checklist Over-engineering

### Phase 4: code-review
- [ ] CR-1 response envelope drift (Step 5.85)
- [ ] CR-2 FORCE RLS consistency (Supabase-Specific)
- [ ] CR-3 heavy dep static import (Step 5.5)
- [ ] CR-4 staleTime: 0 + realtime (Supabase-Specific)
- [ ] Cross-ref S1 in `~/.claude/rules/realtime-by-default.md`
- [ ] Cross-ref S5 in auto-health.md (optional Trigger)

### Phase 6: Verification
- [ ] All 7 standards exist + `wc -l` check
- [ ] Skill scores 90+ via `/artifact-scorer`
- [ ] Cross-ref propagation grep
- [ ] CLAUDE.md caps verified (`wc -l` <= 200)
- [ ] security-reviewer spawn over S1 + S7
- [ ] auto-health spot-check
- [ ] Functional smoke (dummy violations -> polish-template detects)
- [ ] PR feat -> dev in pareto

## Session log

### 2026-05-15 Session 1
- Pre-flight done. Ecosystem WIP committed as `ac1d65f`.
- Standards location decision: user-level (`~/.claude/agent-os/standards/`), not project-level.
- Dirs created. progress.md initialized.
- Next: validate S6 overlap, then start S1.
