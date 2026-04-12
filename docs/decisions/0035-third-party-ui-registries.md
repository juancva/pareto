# ADR-0035: Third-Party UI Component Registries

**Status:** Accepted
**Date:** 2026-03-28
**Deciders:** Juan Camilo + Claude

## Context

During Phase 4A planning (account dashboard + header), we discovered that our component search workflow (`/find-ui-components` skill and `ui-component-researcher` agent) did not present a comprehensive catalog of options from all available registries. The user had to ask multiple times about specific libraries before getting a full picture.

We evaluated 7 third-party libraries for compatibility with our shadcn/ui (Radix-based) stack.

## Decision

Adopt a 3-tier architecture for component sources:

**Tier 1 (default, 90% of needs):** shadcn/ui core + blocks, Supabase UI
**Tier 2 (additive, category-specific):** Vercel AI Elements (AI), Tremor (charts/dataviz), Magic UI (animations), Aceternity UI (animations)
**Tier 3 (per-fork evaluation):** shadcnblocks (marketing, paid), Tailwind UI (paid)

## Evaluated and Rejected

| Library                    | Reason for rejection                                                                                                                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **COSS UI** (ex-Origin UI) | Switched from Radix to Base UI. Architectural conflict with shadcn/ui stack. Mixing Radix and Base UI in the same project causes: conflicting event handlers, inconsistent focus/keyboard behavior, two competing accessibility systems. |
| **Origin UI** (legacy)     | Unmaintained. Superseded by COSS UI (which is also excluded).                                                                                                                                                                            |

## Consequences

- `/find-ui-components` skill updated with tiered search and conditional options catalog
- `ui-component-researcher` agent updated with comparison table requirement for Tier 2/3 results
- `design-system-ecosystem.md` expanded with full tiered registry reference
- Blueprint CLAUDE.md updated with Magic UI as source #5, COSS UI exclusion warning
- Future sessions will not re-debate COSS UI inclusion (documented here)

## Notes

- Aceternity UI CLI compatibility is unverified per-component. Left as "verify per component" rather than excluded.
- shadcnblocks requires an API key for CLI install. Free tier available.
- The `/find-ui-components` options catalog is conditional (only triggers for animations, marketing layouts, or when Tier 2/3 has results). Not mandatory for every search.
