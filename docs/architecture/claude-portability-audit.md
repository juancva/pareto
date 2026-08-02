# `.claude/` Portability Audit

> Goal: Make `pareto/.claude/` self-sufficient so a forker (or this user on a fresh machine) gets ~80% of the value without needing the user-level `~/.claude/` ecosystem.

**Date:** 2026-04-06
**Phase:** 1 of 3 (audit, read-only)
**Inputs scanned:** `CLAUDE.md` (261 lines), `.claude/rules/*.md` (23 files, 1232 lines)

## Legend

- **CRITICAL** — referenced flow is essential to the boilerplate value prop. Must port to project scope (slim version) OR explicitly mark as Enhanced.
- **NICE** — improves productivity but boilerplate is usable without it. Mark Enhanced and degrade gracefully.
- **PERSONAL** — user-level preference / personal workflow. Remove from project CLAUDE.md.

---

## Slash command references

| Reference                              | Where used                                                           | Class    | Action                                                           |
| -------------------------------------- | -------------------------------------------------------------------- | -------- | ---------------------------------------------------------------- |
| `/deslop`                              | CLAUDE.md (quality gate), design-system-enforcement.md               | NICE     | Mark Enhanced. Fallback: manual cleanup before commit.           |
| `/full-review`                         | CLAUDE.md (quality gate), session-health-check.md, suggest-web-qa.md | NICE     | Mark Enhanced. Fallback: lint + tsc + manual reviewer.           |
| `/full-review-loop`                    | suggest-smoke-test.md, suggest-web-qa.md, session-health-check.md    | NICE     | Mark Enhanced.                                                   |
| `/visual-qa`                           | CLAUDE.md, suggest-qa-tests.md                                       | NICE     | Mark Enhanced.                                                   |
| `/visual-qa-loop`                      | (referenced indirectly)                                              | NICE     | Mark Enhanced.                                                   |
| `/find-ui-components`                  | CLAUDE.md, design-system-enforcement.md                              | CRITICAL | Port slim version (search order doc only).                       |
| `/design-first-ui`                     | CLAUDE.md (UI/UX Pipeline)                                           | CRITICAL | Port slim version (workflow checklist).                          |
| `/update-docs`                         | CLAUDE.md, dac.md, documentation.md, post-migration-doc-sync.md      | CRITICAL | Port slim version (inventory + app-snapshot sync).               |
| `/ship-feature`                        | CLAUDE.md, pareto-readme-sync.md, suggest-smoke-test.md           | CRITICAL | Port slim version (mark shipped + template-capabilities update). |
| `/capture-knowledge`                   | CLAUDE.md, dac.md                                                    | CRITICAL | Port slim version (append to memory/docs).                       |
| `/record-decision`                     | CLAUDE.md, dac.md                                                    | CRITICAL | Port slim version (create ADR).                                  |
| `/smoke-test`                          | CLAUDE.md, suggest-smoke-test.md                                     | CRITICAL | Port slim version (run project test scripts).                    |
| `/init-docs-architecture`              | dac.md                                                               | NICE     | Mark Enhanced.                                                   |
| `/sync-status`, `/sync-project-status` | CLAUDE.md, dac.md                                                    | NICE     | Mark Enhanced.                                                   |
| `/eval-absorb-external-url-content`    | dac.md                                                               | PERSONAL | Remove.                                                          |
| `/capture-capability`                  | CLAUDE.md                                                            | CRITICAL | Already exists at `.claude/skills/capture-capability/`. Keep.    |
| `/generate-qa-tests`                   | suggest-qa-tests.md                                                  | NICE     | Mark Enhanced.                                                   |
| `/web-qa`                              | suggest-web-qa.md                                                    | NICE     | Mark Enhanced.                                                   |
| `/gcp-verify-deploy`                   | suggest-smoke-test.md                                                | PERSONAL | Remove (GCP-specific, not core boilerplate).                     |
| `/start-wave`                          | CLAUDE.md (Worktrees)                                                | PERSONAL | Remove.                                                          |
| `/agent-os:inject-standards`           | CLAUDE.md (Standards injection)                                      | NICE     | Mark Enhanced.                                                   |
| `/senior-commit`                       | CLAUDE.md (Commit Convention)                                        | NICE     | Mark Enhanced. Fallback: standard `git commit`.                  |
| `/session-end`, `/thread-end`          | MEMORY.md note in CLAUDE.md                                          | PERSONAL | Remove from project CLAUDE.md mention.                           |

## Agent references

| Reference                 | Where used                                    | Class | Action                                                           |
| ------------------------- | --------------------------------------------- | ----- | ---------------------------------------------------------------- |
| `doc-manager`             | CLAUDE.md, dac.md, post-migration-doc-sync.md | NICE  | Mark Enhanced. Fallback: run port `/update-docs` skill manually. |
| `builder`                 | CLAUDE.md (standards injection)               | NICE  | Mark Enhanced.                                                   |
| `ui-builder`              | design-system-enforcement.md                  | NICE  | Mark Enhanced.                                                   |
| `migrator`                | migration-timestamp.md                        | NICE  | Mark Enhanced.                                                   |
| `supabase-specialist`     | (implicit)                                    | NICE  | Mark Enhanced.                                                   |
| `debugger`, `error-fixer` | CLAUDE.md (PostHog/Sentry MCP)                | NICE  | Mark Enhanced.                                                   |

## Rules from `~/.claude/rules/` not present in project that are CRITICAL to port

| Source rule                       | Why critical for Pareto                                                                                                                | Action                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `protect-prebuilt-code.md`        | Pareto heavily uses shadcn/ui, Supabase UI, Vercel AI Elements. Without this rule, AI will rewrite vendored code on first review pass. | **PORT** to `.claude/rules/protect-prebuilt-code.md`        |
| `verification-before-claims.md`   | Generic quality gate. Prevents "tests pass" claims without running tests.                                                                 | **PORT** to `.claude/rules/verification-before-claims.md`   |
| `design-first-workflow.md`        | Already referenced in `CLAUDE.md` line 173. Currently broken (file does not exist project-side).                                          | **PORT** to `.claude/rules/design-first-workflow.md`        |
| `component-install-adaptation.md` | Pareto installs shadcn/blocks frequently. Auto-adaptation is part of the value prop.                                                   | **PORT** to `.claude/rules/component-install-adaptation.md` |

## Rules to NOT port (personal / not portable)

| Rule                           | Why exclude                                                                |
| ------------------------------ | -------------------------------------------------------------------------- |
| `auto-health.md`               | Tied to user-level memory + ecosystem layout.                              |
| `ai-cost-tracking.md`          | Project doesn't use AI yet (auth-only). Re-evaluate when AI features land. |
| `pm-sync.md`                   | Hardcodes Linear MCPs the forker won't have.                               |
| `protect-critical-config.md`   | About `~/.claude/settings.json` itself.                                    |
| `tech-stack-awareness.md`      | About user-level memory patterns.                                          |
| `description-writing-style.md` | Personal voice preference (and forces ASCII / no em dashes).               |
| `github-links.md`              | Personal interaction style.                                                |
| `plan-self-review.md`          | Tied to user-level planning pipeline.                                      |
| `browser-tools.md`             | Already covered by project-level MCP config.                               |
| `shadcn-card-padding.md`       | NICE-to-port; small. **OPTIONAL PORT** (5 min effort).                     |
| `suggest-test-audit.md`        | Depends on `/test-audit` user-level skill.                                 |

## Project rules to ADJUST

| Rule                           | Issue                                                                            | Fix                                                             |
| ------------------------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `suggest-qa-tests.md`          | Suggests `/generate-qa-tests` and `/visual-qa` without fallback                  | Add: "If you don't have user-level skills, run tests manually." |
| `suggest-smoke-test.md`        | Suggests `/smoke-test` (which we're porting) and `/gcp-verify-deploy` (personal) | Update reference; remove GCP.                                   |
| `suggest-web-qa.md`            | Suggests `/web-qa` and `/full-review-loop`                                       | Mark as Enhanced.                                               |
| `pareto-readme-sync.md`     | Triggers on `/ship-feature` (which we're porting)                                | OK after port.                                                  |
| `dac.md`                       | References 7+ user-level skills                                                  | Replace with ported slim versions; mark rest Enhanced.          |
| `session-health-check.md`      | Auto-creates Linear tickets via sub-agents                                       | Mark Linear integration as optional.                            |
| `documentation.md`             | OK as-is (project-agnostic guidance)                                             | No change.                                                      |
| `technical-inventory-sync.md`  | OK as-is                                                                         | No change.                                                      |
| `post-migration-doc-sync.md`   | Mentions `doc-manager` agent                                                     | Add fallback: "or run skill in main thread".                    |
| `design-system-enforcement.md` | Mentions `/find-ui-components`, `/deslop`                                        | After port: OK.                                                 |

## Skills currently in project

| Skill                 | Status   |
| --------------------- | -------- |
| `capture-capability/` | OK, keep |
| `resend-setup/`       | Merged into `setup-resend/` (DNS detail -> `setup-resend/reference/dns.md`), deleted |

## Skills to CREATE (slim project versions)

Priority order (1 = first):

1. `update-docs` — sync inventory + app-snapshot + CHANGELOG. Most-referenced skill.
2. `ship-feature` — mark feature shipped + update template-capabilities.md.
3. `record-decision` — create new ADR in `docs/decisions/`.
4. `capture-knowledge` — append note to memory or create doc.
5. `find-ui-components` — search order checklist (no MCP integration, just doc).
6. `smoke-test` — run project test scripts (`pnpm test:critical`, etc.).

**Skip these (deferred to user-level):** `full-review`, `visual-qa`, `frontend-review`, `iterate`, `debug`, `deslop`, `web-qa`, `generate-qa-tests`, `design-first-ui`, `init-docs-architecture`, `senior-commit`, planning pipeline. Too coupled to user ecosystem.

## CLAUDE.md content to REMOVE (personal)

| Line(s)           | Content                                                                | Why remove                 |
| ----------------- | ---------------------------------------------------------------------- | -------------------------- |
| 252               | `the retired specs/planning workflow (see ADR-0133; replacement on roadmap)`                      | Personal tracking          |
| 244-252 (PM Tool) | Linear PKO config                                                      | Personal workspace         |
| 191               | `/start-wave` mention                                                  | Personal worktree workflow |
| 237               | `MEMORY.md` thread-end / session-end note                              | Personal lifecycle         |
| 241               | Reference to `~/.agents/docs/planning-pipeline.md`, `ai-build-loop.md` | Personal docs              |
| 229               | `/agent-os:inject-standards` runs                                      | Personal pipeline          |

## Phase 2 deliverables (next phase, NOT this phase)

- 4 new project rules (port + adapt from `~/.claude/rules/`)
- 6 new project skills (slim SKILL.md each)
- Optional: `shadcn-card-padding.md` rule

## Phase 3 deliverables

- Restructured `CLAUDE.md` with `## Core` and `## Enhanced` sections
- New `.claude/README.md` explaining the 3-tier model (Core / Enhanced / Personal-excluded)
- Updated `suggest-*` rules with fallbacks
- Updated `dac.md` with fallbacks
- Update root `README.md` with "What you get in `.claude/` when you fork"

## Verification (Phase 1 smoke checkpoint)

- [x] Doc exists at `docs/architecture/claude-portability-audit.md`
- [x] Has at least 1 entry per category (Critical / Nice / Personal)
- [x] Lists all slash commands found in scan
- [x] Lists all agent references found in scan
- [x] Identifies rules to port (4) and skills to create (6)
