# ADR-0089: Cross-Platform Feature Parity (Web-First, Share via Packages, UI per Surface)

- **Status:** Superseded by 0137
- **Date:** 2026-05-16
- **Supersedes:** None (meta ADR linking 0060, 0061, 0062, 0088)

## Context

Pareto is a forkable template that ships both a Next.js web app and an Expo mobile app from the same monorepo. Features regularly need to live on both surfaces. Without an explicit decision rule, every new feature creates pressure to either (a) duplicate logic in both `apps/web/lib/` and `apps/mobile/src/lib/` or (b) over-abstract by trying to share UI components across platforms.

Three prior ADRs codified slices of the answer:

- ADR-0060: `packages/ui` is an intentional stub; web uses shadcn/ui, mobile uses react-native-reusables. Design tokens at `packages/config/tailwind/tokens.ts` are the cross-platform SSoT, not components.
- ADR-0062: Backend layer hierarchy is RPC > Edge Function > Route Handler > Server Action. Server Actions break mobile parity (Expo cannot call `"use server"`).
- ADR-0088: One canonical hook per entity in `packages/hooks/src/`. Direct `supabase.from/rpc` calls from screens are forbidden.

But there was no single decision document that explains the meta-pattern (the WHY behind those three slices) or codifies the workflow when adding a new cross-platform feature. Mobile Parity Week (Phases 1-6 porting web auth to mobile) exposed the gap.

## Decision

**Web-first parity, share via packages, UI per surface.**

When a feature needs to live on both web and mobile:

1. **DB and backend logic live cross-platform by default.** RPCs in `supabase/migrations/`, Edge Functions in `supabase/functions/`. Never Server Actions for logic mobile will also need.
2. **Data hooks, validators, types, and pure utils live in `packages/`.** Both `apps/web` and `apps/mobile` import from `@pareto/hooks`, `@pareto/validators`, `@pareto/types`, `@pareto/utils`. There is ONE canonical implementation per entity.
3. **UI components are implemented separately per surface.** `apps/web/components/` (shadcn/Radix) and `apps/mobile/src/components/` (react-native-reusables/NativeWind) are independent. They consume the same design tokens (`packages/config/tailwind/tokens.ts`) so the visual language is shared, but implementation diverges by platform constraints.
4. **Implementation order is fixed:** DB migration -> typegen -> validator -> hook -> web UI -> mobile UI. Skipping order doubles the cost (writing the hook in `apps/web/hooks/` first pays step 4 twice).

The full decision tree, anti-patterns, and verification checklist live in the canonical standard.

## Standard

`agent-os/standards/global/cross-platform-development.md` (extended with "Web-First Parity Flow" section, 2026-05-16)

## Enforcement

- Edit-time rule: `~/.claude/rules/cross-platform-parity.md` flags mobile helpers that duplicate a `packages/` or `apps/web/` symbol
- Companion rules already in place: `entity-hook-ssot.md`, `backend-layer-selection.md`
- Reviewers `code-reviewer`, `mobile-reviewer`, `architecture-reviewer` cite the standard

## Consequences

**Positive:**

- Zero duplication of business logic, validators, or types between web and mobile
- New features ship on both surfaces faster (hook written once)
- Forks get cross-platform parity by default, not as opt-in work
- Reviewers have a SSoT to cite, builders have a workflow to follow

**Negative / accepted trade-offs:**

- Promoting a symbol from `apps/web/lib/` to `packages/` carries a small upfront cost (export config, package.json, import graph). The trade is "pay it once, save it in every future fork."
- Engineers used to "just create a hook in apps/" need to learn the packages convention. The rule and reviewers shorten the learning curve.

## Related

- ADR-0060 (packages/ui stub intentional)
- ADR-0061 (env sync between apps)
- ADR-0062 (backend layer selection)
- ADR-0088 (entity-hook SSoT)
- Standard: `agent-os/standards/global/cross-platform-development.md`
- Rule: `~/.claude/rules/cross-platform-parity.md`
