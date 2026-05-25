# Browser Engine Policy

Project-level mirror of `~/.claude/rules/browser-engine-policy.md`. ADR: `docs/decisions/0105-browser-engine-policy.md`.

When a skill, agent, or task drives a real browser (form fill, OAuth click-through, signup, DNS dashboard, scrape post-auth UI), the engine choice is governed by this policy. Forks of this template inherit it via this file.

## Trigger

You are about to invoke a browser automation step inside `/setup-providers`, `/setup-supabase`, `/setup-vercel`, `/setup-stripe`, `/setup-resend`, `/visual-qa`, `/audit-ui-ux`, `/dogfood`, `/web-qa`, or any skill/agent that drives a browser.

## Policy

| Engine | When |
|---|---|
| `agent-browser` (DEFAULT) | Headless automation, scriptable flows, OAuth click-throughs without 2FA, form fills, screenshots. No human in the loop. |
| `claude --chrome` (FALLBACK) | ONLY when ONE of these signals is present: (a) captcha in flow, (b) 2FA visible code required, (c) extracting UI state that already depends on a logged-in human session, (d) provider explicitly blocks headless. |
| Chrome DevTools MCP | Deep debugging only (network, perf, memory). Never for form fills. |
| Lighthouse / `/web-qa` | Quantitative audit only. |

## Decision sequence

1. Can `agent-browser` headless do it? Use it.
2. Captcha, OTP input, biometric prompt, or "verify it's you" challenge in the flow? `claude --chrome`.
3. Value lives only in a UI that assumes a logged-in human? `claude --chrome`.
4. None of the above? `agent-browser`. "Just in case" is not a valid reason.

## Skill authoring requirement

Skills that drive browsers MUST include a "Browser engine" section citing this rule and the engine they chose. Example:

```
## Browser engine

Default: agent-browser (per `.claude/rules/browser-engine-policy.md`).
Fallback to `claude --chrome` ONLY if {signal-a/b/c/d}.
```

## Review enforcement

`/code-review` and `/full-review-loop` MUST flag any `claude --chrome` invocation that is not accompanied by a cited signal. Severity: should-fix.

## Skip when

- Work is non-browser (DB, CLI, file edit, API).
- An ADR overrides the default for a specific provider with a documented reason.
- User says "use claude --chrome for this" in the current conversation (one-shot, do not generalize).

## Cross-references

- ADR: `docs/decisions/0105-browser-engine-policy.md`
- User-level mirror: `~/.claude/rules/browser-engine-policy.md`
- Tool ecosystem reference: ADR-0021
- Sister rule: `~/.claude/rules/agent-browser-freshness.md`
