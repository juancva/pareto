---
description: "Ledger of rules archived from .claude/rules/ (gitignored _archived/). Fork-impact notes for archived policy mirrors. Loads only when editing rules."
paths: [".claude/rules/**"]
---

# Archived Rules Log

Tracked ledger of `.claude/rules/` files moved to `.claude/_archived/rules/` (gitignored).
Rationale: "more is less" / prevent AI rigidity / guide-don't-instruct. The cost lives in
**always-on rules** (no `paths:` frontmatter) which inject into every session and count against
the auto-loaded context budget (`documentation.md`: CLAUDE.md + @refs + no-`paths:` rules < 500 lines).
Path-scoped rules are lazy (load only on matching files) and were kept.

`_archived/` is gitignored, so archived files do NOT travel to forks. This ledger does.

## 2026-06-08 — aggressive trim (10 rules archived, 2 reconfigured, 1 consolidated)

### Archived: behavioral nag / radar (always-on, no refs, non-security)
| Rule | Why archived | Fork impact |
|------|--------------|-------------|
| `suggest-qa-tests` | Forces a "run /generate-qa-tests" nag after tasks. Instruction, not guidance. | None. Skills still exist; invoke on demand. |
| `suggest-smoke-test` | Same nag pattern for /smoke-test. | None. |
| `suggest-web-qa` | Same nag pattern for /web-qa. | None. |
| `blueprint-readme-sync` | README-update nag; carried stale "blueprint" brand (now "pareto"). | None. |
| `ci-failure-radar` | 4.7KB always-on passive `gh` radar at session start / CI mentions. Self-invented after 2 failures. | None functional. If a fork wants passive CI diagnostics, restore from `_archived/`. |
| `session-health-check` | Forced start-of-session app-snapshot scan. | None. `/full-review` + app-snapshot still cover health. |
| `supabase-foundation-sync` | Doc-sync nag; overlaps `post-migration-doc-sync` + `technical-inventory-sync` (both kept). | None. |

### Archived: policy mirrors (always-on rigid matrices) — FORK NOTE
| Rule | Why archived | Fork impact (IMPORTANT) |
|------|--------------|--------------------------|
| `browser-engine-policy` | Project-level mirror of `~/.claude/rules/browser-engine-policy.md`. Always-on decision matrix. | A fork by another user has NEITHER the local mirror NOR the author's `~/.claude` global. The policy (agent-browser headless default, `claude --chrome` fallback only on captcha/2FA/post-auth) is preserved in `docs/decisions/0105-browser-engine-policy.md` (tracked). Skills (`/setup-providers`, `/visual-qa`, etc.) reference this rule textually; intent survives in their own "Browser engine" sections. To re-enable as a project rule, restore from `_archived/` or upstream global. |
| `tool-cli-first-policy` | Project-level mirror of `~/.claude/rules/tool-cli-first-policy.md`. Always-on. | Same as above. Policy (prefer official CLI over MCP; MCP only when no CLI / CLI lacks op / runtime-interactive / vendor blocks). Sister rule `browser-engine-policy` archived too. Restore from `_archived/` if a fork wants it enforced as a rule. |

### Archived: consolidated
| Rule | Folded into | Fork impact |
|------|-------------|-------------|
| `ui-ux-standards-gateway` | `design-system-enforcement.md` (path-scoped, already covers spacing checks 6/7/49/50) + `agent-os/standards/frontend/spacing-scale.md` + `index.yml` frontend section (all tracked). | None. Routing/spacing SSoT now lives in the path-scoped rule + standards. |

### Reconfigured (kept, made lazy via `paths:` instead of always-on)
| Rule | Change |
|------|--------|
| `mandatory-page-metadata` | Added `paths: ["apps/*/app/**/page.tsx"]`. Security/SEO value kept; no longer always-on. |
| `log-sanitization` | Added `paths:` (TS/TSX source in apps + packages). PII-in-logs guard kept; loads only on code, not docs/planning sessions. |

## Restore
- Single rule: `cp .claude/_archived/rules/<name>.md .claude/rules/`
- Or from git history (pre-2026-06-08 trim): `git show <sha>:.claude/rules/<name>.md`
