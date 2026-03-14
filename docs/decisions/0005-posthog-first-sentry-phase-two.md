---
ID: ADR-0005
TITLE: PostHog First, Sentry in Phase 2
AI_CONTEXT: Load when evaluating observability strategy, choosing between PostHog and Sentry, or designing the lib/observability/ layer.
DEPENDENCIES: []
TECH: [domain]
---

# 0005. PostHog First, Sentry in Phase 2

**Date:** 2026-03-07
**Status:** accepted

## Context and Problem Statement

The boilerplate needs an observability strategy covering: error tracking, analytics events, session replay, and feature flags. The two primary options are PostHog and Sentry, which partially overlap in error tracking but differ significantly in other capabilities.

## Considered Options

- **PostHog only** — one SDK covering errors, analytics, session replay, flags; free tier includes 100K errors/month + MCP server for AI-assisted debugging
- **Sentry only** — industry standard for deep error tracking and stack traces; no analytics/flags
- **PostHog first (Phase 1) + Sentry as Phase 2 complement** — PostHog for broad observability; Sentry added later for deep production debugging when the app has real users
- **Sentry + separate analytics tool** — splits concerns but doubles SDK count and cost

## Decision Outcome

**Chosen:** PostHog first, Sentry as Phase 2 complement — PostHog provides the 80/20 observability coverage (errors + analytics + replay + flags in one SDK + free generous tier + MCP server for AI debugging). Sentry added in Phase 2 when production depth matters.

### Consequences

- Single SDK to configure in Phase 1 (lower friction for new projects)
- All observability goes through `lib/observability/` — no direct PostHog imports outside that folder
- MCP server (`.mcp.json`) enables AI-assisted debugging via Claude Code
- Sentry added in Phase 2 as a deep-debugging complement, not a replacement
- The centralized `lib/observability/` layer means swapping or adding providers requires changes in one place only
