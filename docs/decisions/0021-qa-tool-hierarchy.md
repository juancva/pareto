---
ID: ADR-0021
TITLE: QA Tool Hierarchy with Agent-Browser as Primary
AI_CONTEXT: Load when choosing browser automation tools for testing, QA, visual regression, or E2E workflows
DEPENDENCIES:
  - decisions/0019-progressive-testing-strategy.md
---

# 0021. QA Tool Hierarchy with Agent-Browser as Primary

**Date:** 2026-03-24
**Status:** accepted

## Context and Problem Statement

The QA ecosystem has four browser automation tools (agent-browser, claude --chrome, Chrome DevTools MCP, TestSprite) with overlapping capabilities. Several skills still treat agent-browser as "future" despite it maturing to v0.22.0 with 140+ commands, visual regression (diff screenshot), batch execution, and 93% fewer tokens than alternatives. This ambiguity causes inconsistent tool selection across skills and agents.

## Considered Options

- **Agent-browser as primary for all autonomous/headless QA** with claude --chrome reserved for authenticated/human-assisted flows, Chrome DevTools MCP for deep debugging, and TestSprite for discovery at scale.
- **claude --chrome as primary** (status quo). Simpler setup but requires Chrome extension, cannot run headlessly or in CI, and consumes significantly more tokens.
- **Playwright as primary E2E** with agent-browser as lightweight alternative. Premature since Playwright is not configured yet and agent-browser covers the headless E2E gap today.

## Decision Outcome

**Chosen:** Agent-browser as primary for all autonomous/headless QA. Each tool has a clear, non-overlapping role:

| Scenario | Tool |
|----------|------|
| Autonomous headless E2E | agent-browser |
| Visual QA (pre-ship, 3 viewports) | agent-browser |
| Visual regression (baseline diff) | agent-browser `diff screenshot` |
| Human-assisted QA (CAPTCHA, 2FA) | claude --chrome |
| Quantitative audit (Lighthouse) | `/web-qa` (Lighthouse CLI + agent-browser) |
| Deep debugging (network, perf) | Chrome DevTools MCP |
| Test discovery at scale | TestSprite |

### Consequences

- Skills (`/visual-qa`, `/generate-qa-tests`) gain headless mode, enabling CI-ready visual QA without Chrome extension dependency
- Token consumption drops significantly for E2E workflows (93% fewer tokens with snapshot+refs model)
- claude --chrome retains value for flows requiring real browser session (cookies, OAuth, CAPTCHA)
- Visual regression becomes lightweight (agent-browser `diff screenshot`) without requiring full Playwright setup

## Amendments

### 2026-05-19: agent-browser wired-ready; OAuth callback E2E gated on fixture

The agent-browser CLI is installed and reachable (`which agent-browser` returns a
valid path; the snapshot+refs model in `~/.claude/skills/agent-browser/SKILL.md`
is current). Wiring it into the Pareto test suite for negative paths costs under
30 minutes.

The blocker for closing BUG-005 (OAuth callback E2E) is not the tool: it is the
OAuth fixture. Three options were considered and none has been picked yet:

- Real Google OAuth: credentials policy forbids keys in the repo; CI vault + 2FA
  ops cost is non-trivial
- Supabase test-mode JWT via `auth.signInWithIdToken`: 2-4h setup (GoTrue config
  + local signing key + fixture helper); recommended option going forward
- Service-role cookie injection: cheap (~1h) but bypasses the handler entirely,
  so it does not actually exercise the PKCE exchange BUG-005 was filed against

Full spec, including the three test cases (missing-code negative, invalid-code
negative, valid-round-trip positive): `docs/qa/2026-05-19-oauth-callback-e2e-spec.md`.

BUG-005 remains open in `docs/product/app-snapshot.md`; the row now links to
the spec and notes the fixture-decision blocker.

This amendment does not change the tool hierarchy decided above; it records the
known-gap state for the OAuth E2E specifically so future passes start from a
fixture decision rather than rediscovering the trade-off.
