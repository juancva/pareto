---
ID: ADR-0042
TITLE: nuqs Adoption for URL State Management
AI_CONTEXT: Load when implementing URL-synced state (filters, pagination, search, tab deep-linking) or evaluating state management libraries for query params
DEPENDENCIES:
  - decisions/0027-minimal-base-installable-features.md
---

# 0042. nuqs Adoption for URL State Management

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

Blueprint needs a standard pattern for URL-synced state (filters, pagination, search, tab deep-linking) that forks inherit. Manual `useSearchParams` + `router.push` wiring is verbose, error-prone, and inconsistent across components. Each fork would need to solve this independently, leading to divergent patterns and repeated boilerplate.

## Considered Options

- **Manual useSearchParams + router.push** — Direct Next.js APIs with no abstraction. Requires manual type coercion, history management, and debounce logic in every component.
- **nuqs** — Purpose-built library for Next.js URL search param state. Type-safe parsers, built-in debounce, history control, and adapter support for non-Next.js stacks.
- **Custom hook abstraction** — Build a project-specific `useUrlState` hook wrapping `useSearchParams`. Lower dependency count but requires maintenance and testing.

## Decision Outcome

**Chosen:** Adopt nuqs as the standard library for URL search param state in Next.js projects. `NuqsAdapter` installed in root layout. No parser presets created in the boilerplate (YAGNI: forks create their own based on their domain). For other stacks (Vite+React), nuqs works via framework adapters. For Flutter projects, use GoRouter query params natively.

### Consequences

- `useQueryState`/`useQueryStates` replace manual `useSearchParams` wiring for all URL-synced state
- Type-safe URL params with built-in parsers (integer, string, array, boolean) eliminate manual coercion bugs
- Debounce and history control (`push` vs `replace`) are built in, reducing per-component boilerplate
- One new dependency: nuqs (~20KB, ESM-only, actively maintained)
- Forks get a consistent URL state pattern out of the box without reinventing the abstraction
- No opinion on which params to sync: that decision stays with each fork's domain logic
