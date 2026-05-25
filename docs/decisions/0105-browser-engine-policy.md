---
ID: ADR-0105
TITLE: Browser Engine Policy (agent-browser default, claude --chrome fallback)
AI_CONTEXT: Load when a skill, agent, or task needs to drive a real browser (form fill, OAuth, signup, DNS dashboard, scrape post-auth UI). Prescribes the default engine and the 4 fallback signals.
DEPENDENCIES: []
TECH: [domain]
---

# 0105. Browser Engine Policy (agent-browser default, claude --chrome fallback)

**Date:** 2026-05-24
**Status:** accepted

## Context and Problem Statement

Multiple skills in this template need to drive a browser: `/setup-providers` (Supabase, Vercel, Stripe, Resend signups and OAuth links), `/visual-qa`, `/audit-ui-ux`, `/dogfood`, `/web-qa`. Without a prescribed engine, each skill picks ad-hoc between `agent-browser` (headless, scriptable, no human needed) and `claude --chrome` (real Chrome session, requires user to be present). Wrong default in either direction is a product defect:

- Defaulting to `claude --chrome` everywhere stalls otherwise-autonomous flows: every step opens a Chrome window and waits for a human click, even when the provider has no captcha and no 2FA.
- Defaulting to `agent-browser` everywhere stalls on captchas, 2FA prompts, and post-login UI that assumes a human session: the headless agent retries forever or returns garbage.

The choice must be auditable at review time. ADR-0021 already documented the tool ecosystem (agent-browser, claude --chrome, Chrome DevTools MCP, Lighthouse); this ADR locks in the default and the override signals.

## Considered Options

- **Option A (chosen):** `agent-browser` default, `claude --chrome` fallback on 4 signals. Headless is the assumed engine. Fallback ONLY when (a) captcha present, (b) 2FA visible code required, (c) extracting from UI that already depends on a logged-in human session, (d) provider explicitly blocks headless. Reviewers enforce: a skill that uses `claude --chrome` without one of the 4 signals is a rule violation.
- **Option B:** `claude --chrome` default. Rejected: turns the template's setup flow into a 4-stop click-fest. Loses the "autonomous after fork" property that justifies the skill.
- **Option C:** Per-skill discretion (no policy). Rejected: silent drift. Different skills make different choices for the same provider; reviewers cannot tell intent from a code diff.

## Decision Outcome

**Chosen:** Option A. Default is `agent-browser`. The 4 signals above are the EXHAUSTIVE list of fallback triggers. The policy lives in two mirrored rules (user-level + project-level) so it travels with forks AND with the user's personal workflows.

### Consequences

- `/setup-providers` and sub-skills (`/setup-supabase`, `/setup-vercel`, `/setup-stripe`, `/setup-resend`) implement browser steps with `agent-browser` first, escalating to `claude --chrome` only on a documented signal.
- Reviewers (`/code-review`, `/full-review-loop`) gain a check: any `claude --chrome` invocation must cite one of the 4 signals in a comment or in the skill's "Browser engine" section.
- Forks of this template inherit the policy via the project-level rule. The user's personal layer inherits the same policy via the user-level rule, so behavior is consistent across all their projects.
- Cost: a real provider that adds a captcha mid-flow (signal-a) requires the skill to fall back at that exact step, which mixes engines within one skill. This is acceptable; the policy explicitly allows per-step decisions.

## Revisit triggers

This ADR should be reopened (superseded by a new ADR, not edited) when:

1. `agent-browser` adds reliable captcha-solving or OTP-injection (then signals (a)+(b) collapse and the fallback list shrinks).
2. A third browser engine appears with materially better tradeoffs (e.g., Playwright with persistent profiles).
3. A provider in the v1 scope (Supabase, Vercel, Stripe, Resend) changes its signup or OAuth flow such that the default no longer works end-to-end.

## Cross-references

- User-level rule: `~/.claude/rules/browser-engine-policy.md`
- Project-level rule mirror: `.claude/rules/browser-engine-policy.md`
- Tool ecosystem reference: ADR-0021 (browser tools hierarchy)
- Consuming skills: `/setup-providers`, `/setup-supabase`, `/setup-vercel`, `/setup-stripe`, `/setup-resend`, `/visual-qa`, `/audit-ui-ux`, `/dogfood`, `/web-qa`
