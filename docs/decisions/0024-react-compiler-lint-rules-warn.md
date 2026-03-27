---
ID: ADR-0024
TITLE: Downgrade React Compiler Lint Rules to Warn
AI_CONTEXT: Load when enabling React Compiler, modifying ESLint config, or seeing react-hooks/set-state-in-effect warnings
DEPENDENCIES: []
---

# 0024. Downgrade React Compiler Lint Rules to Warn

**Date:** 2026-03-27
**Status:** accepted

## Context and Problem Statement

Upgrading `eslint-config-next` from 15.3.1 to 16.2.1 introduced React Compiler ESLint rules (`react-hooks/set-state-in-effect`, `react-hooks/incompatible-library`). These rules flag `setState()` calls inside `useEffect` as cascading render risks. However, `setMounted(true)` and `setInitialized(true)` in `useEffect` are standard SSR hydration patterns used in `theme-switcher.tsx` and `posthog-provider.tsx`. Blueprint does not use React Compiler (it is opt-in).

## Considered Options

- **Downgrade to "warn"** -- keep rules visible but non-blocking until React Compiler is enabled
- **Disable entirely ("off")** -- removes visibility, risks missing real issues when Compiler is enabled
- **Refactor patterns to avoid setState in effect** -- possible but adds complexity for no current benefit since Compiler is not active

## Decision Outcome

**Chosen:** Downgrade to "warn" -- maintains visibility without blocking builds. When Blueprint enables React Compiler, revisit this ADR and either fix the patterns or supersede with a new decision.

### Consequences

- Developers see warnings during `pnpm lint` but builds are not blocked
- When React Compiler is enabled, these warnings surface patterns that need attention
- The `incompatible-library` warning for TanStack Table remains at default (warn), informational only
