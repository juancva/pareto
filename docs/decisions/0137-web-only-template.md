---
ID: ADR-0137
TITLE: Web-only template
AI_CONTEXT: Load when asked about mobile, Expo or React Native support, or why the monorepo ships a single app.
DEPENDENCIES:
  - docs/decisions/0051-monorepo-turborepo-pnpm-workspaces.md
  - docs/decisions/0059-monorepo-structure-lock-contract.md
TECH: [nextjs, domain]
---

# 0137. Web-only template

**Date:** 2026-12-21
**Status:** accepted
**Supersedes:** 0050, 0052, 0060, 0061, 0089, 0097

## Context and Problem Statement

The template shipped a Next.js web app and an Expo mobile app, plus the packages, workflows, skills and
rules that supported the second platform. On 2026-12-21 the owner (Juan) asked to keep only what is
needed. The one fork that uses mobile, Crisscross, holds its own copy of the mobile code, so it does not
depend on the template for it.

## Considered Options

- **Ship web-only (chosen):** remove the Expo app and everything that exists only to support it.
- **Keep the Expo app in the template (rejected):** every fork carries a platform it does not use.

## Decision Outcome

**Chosen:** the template ships web-only. `apps/mobile`, `packages/ui`, the `*.native.ts` files, and the
mobile workflows, skills and rules are removed.

The monorepo itself stays: `apps/web` plus the shared packages, under ADR-0051 and ADR-0059.

### Consequences

- Forks start with one app, one env file and one test runner setup.
- A project that needs mobile recovers the app from the git tag `archive/mobile-expo` and upgrades Expo
  at that point.
- The superseded ADRs remain as the record of how the mobile app was built.
