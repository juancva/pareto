---
ID: ADR-0022
TITLE: PostHog Optional, DB Logging as Default for Forks
AI_CONTEXT: Load when discussing observability strategy, fork setup, boilerplate defaults, or what ships by default vs opt-in
DEPENDENCIES:
  - decisions/0005-posthog-first-sentry-phase-two.md
  - decisions/0020-db-first-logging-philosophy.md
---

# 0022. PostHog Optional, DB Logging as Default for Forks

**Date:** 2026-03-25
**Status:** accepted

## Context and Problem Statement

The boilerplate ships PostHog as a hard dependency with full observability wiring (error tracking, analytics, session replay, feature flags). While the code degrades gracefully when env vars are missing, documentation and standards treat PostHog as the primary observability tool "for all forks." This creates confusion: developers forking the template may think PostHog is required, when the DB logging system (system_logs, audit_logs, analytics_events, integration_logs) is fully self-contained and works without any external service.

Similarly, Linear is used as the PM tool for building this boilerplate, but forks should default to local tracking (plan-status.yml, roadmap-ideas.md, CHANGELOG.md).

## Considered Options

- **Option A: Keep PostHog installed, reframe as opt-in via documentation** — PostHog packages stay in package.json, code stays as-is (already env-gated), only docs and standards get reframed to position DB logging as the default and PostHog as an optional complement.
- **Option B: Remove PostHog from package.json entirely** — Forks start clean, developers add PostHog packages manually when needed. Requires conditional imports or build-time checks to avoid import errors.

## Decision Outcome

**Chosen:** Option A (keep installed, reframe docs) — The runtime code already degrades gracefully: PostHog never initializes without env vars, dynamic imports prevent bundle crashes, and null guards protect all call sites. Removing packages would add complexity (conditional imports, setup wizard package installation) for minimal gain. Tree-shaking handles unused code paths.

### Consequences

- DB logging is positioned as the always-on, zero-config baseline for all forks
- PostHog activates only when `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` are set in `.env.local`
- Documentation, standards, and CLAUDE.md must distinguish "boilerplate defaults" (DB logging, local tracking) from "creator/power-user tools" (PostHog, Linear)
- Phase 1E setup wizard offers PostHog as an optional step at the end of onboarding
- Linear remains a creator tool for this project; forks use `/connect-pm` to choose their own PM tool or stay local
- Three PostHog packages remain in node_modules for all forks (minor disk cost, no runtime cost)
