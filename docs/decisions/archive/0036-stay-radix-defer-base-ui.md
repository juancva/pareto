---
TITLE: Stay on Radix, defer Base UI migration
STATUS: superseded
DATE: 2026-03-29
DECISION_TYPE: technology-choice
CONTEXT: Phase 4A design research revealed shadcn/ui supports both Radix and Base UI since January 2026. User requested migration evaluation.
---

# ADR-0036: Stay on Radix, Defer Base UI Migration

**Status:** Superseded by [ADR-0076](0076-intent-to-migrate-base-ui.md)

## Status

Superseded by ADR-0076 (2026-04-13). Base UI is now a valid option in shadcn/ui with
identical import paths and 70+ components. The migration blockers below still apply as
a "migration gate" in ADR-0076, but the philosophical decision has reversed: new projects
default to Base UI; Pareto will migrate when the 4 gates are verified.

~~Accepted (2026-03-29)~~

## Context

shadcn/ui officially supports Base UI as a first-class primitive library alongside Radix since January 2026. Base UI offers theoretical advantages: explicit render props (more debuggable), 35-40% lighter bundle per component, single tree-shakeable package, active MUI team backing.

The user requested evaluation of migrating Pareto from Radix to Base UI.

## Decision

**Stay on Radix.** Base UI migration is blocked by incompatibilities with Pareto's core dependencies.

## Blocking Issues (March 2026)

1. **Supabase UI**: incompatible with Base UI mode. Registry components depend on Radix-backed shadcn primitives and `asChild` patterns that Base UI removes. (Verified via registry JSON inspection)

2. **Vercel AI Elements**: incompatible. Open issue #383 (github.com/vercel/ai-elements/issues/383) requesting Base UI support, filed 2026-02-25, no response or timeline.

3. **`buttonVariants` in Server Components**: Base UI Button is marked `"use client"`, breaking `buttonVariants` imports in Server Components and layouts. Issue #9428. This is a regression from Radix behavior in Next.js App Router projects.

4. **cmdk, vaul, sonner**: still depend on Radix internally (issue #9191). A "Base UI project" would carry both `@base-ui/react` AND `radix-ui` as dependencies, defeating the purpose.

## Consequences

- All shadcn/ui components continue using Radix primitives (`radix-vega` preset)
- COSS UI remains excluded (Base UI-based, incompatible with Radix project)
- Supabase UI and Vercel AI Elements remain fully available
- No mixed-dependency risk in forks

## Re-evaluation Trigger

Revisit when ALL three conditions are met:

1. Vercel AI Elements announces Base UI support
2. `buttonVariants` Server Component issue #9428 is resolved
3. cmdk/vaul publish Radix-free variants

Estimated: Q4 2026 at earliest.

## Research Sources

- shadcn/ui Changelog: January 2026 Base UI Documentation
- shadcn/ui Changelog: March 2026 CLI v4
- GitHub Discussion #9562: Shadcn UI Migration Guide (Radix to Base UI)
- GitHub Issue #9428: buttonVariants Server Component breakage
- GitHub Issue #9191: cmdk/vaul Radix dependency
- GitHub Issue #383: Vercel AI Elements Base UI request
- Supabase UI registry JSON (current-user-avatar-nextjs, password-based-auth-nextjs)
- fratino.dev, pkgpulse.com, preblocks.com comparisons
