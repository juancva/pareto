---
ID: ADR-0060
TITLE: packages/ui Intentional Stub -- Shared Token Strategy Over Shared Components
AI_CONTEXT: Load when considering adding shared UI components to packages/ui, evaluating cross-platform component libraries, or deciding whether to implement Tamagui/react-native-web
DEPENDENCIES:
  [
    "decisions/0050-react-native-adoption-expo.md",
    "decisions/0051-monorepo-turborepo-pnpm-workspaces.md",
    "decisions/0052-universal-code-sharing-patterns.md",
  ]
TECH: [react-native, expo, nextjs, tailwind]
---

# ADR-0060: packages/ui Intentional Stub -- Shared Token Strategy Over Shared Components

## Status

Superseded by 0137 (accepted 2026-04-08)

## Context

Pareto's monorepo has a `packages/ui` directory. During the Wave 3 monorepo migration (ADR-0051), the question arose: should `packages/ui` contain shared UI primitives usable by both `apps/web` and `apps/mobile`?

Web uses **shadcn/ui** (Radix UI + DOM elements). Mobile uses **react-native-reusables** (RN primitives). These two component systems are fundamentally incompatible:

- Web components render to DOM (`<div>`, `<button>`, `<input>`)
- Mobile components render to RN primitives (`<View>`, `<Pressable>`, `<TextInput>`)

No library today bridges this gap without significant trade-offs.

## Options Evaluated

| Option | Description | Trade-offs |
|--------|-------------|-----------|
| Tamagui | Cross-platform styled components (web + RN) | Complex setup, custom compiler, limits access to Radix-specific features, breaking changes in v2, community smaller than shadcn |
| react-native-web | Renders RN components on web | Heavy polyfill, diverges from DOM semantics, incompatible with Radix Portal-based components (Dialog, Sheet, Popover) |
| Shared headless logic only | Logic in packages, UI per platform | Already done via `packages/hooks` |
| Intentional stub | Keep `packages/ui` empty, share tokens via `packages/config` | No trade-offs for current feature set |

## Decision

Keep `packages/ui` as an **intentional stub**. The correct sharing boundary is:

- **Share:** design tokens (`packages/config/tailwind/tokens.ts`), business logic (`packages/hooks`), types (`packages/types`), validation schemas (`packages/validators`)
- **Do not share:** UI components (each platform uses its own library)

The `packages/config/tailwind/tokens.ts` file ensures visual consistency across platforms (same OKLCH color values, same radius) without requiring a shared component system.

## Consequences

**Positive:**
- Zero complexity overhead -- each app uses its platform's native component paradigm
- Full access to Radix (web) and RN primitive APIs without abstraction layers
- Design token changes propagate to both platforms via one file
- No custom compiler required (Tamagui requires its own build step)

**Negative:**
- Some component logic duplication (a Button component exists in both apps, not shared)
- UI behavior must be manually kept in sync between platforms (transitions, states, patterns)

## When to Revisit

Re-evaluate if:
- Tamagui v2 ships with stable Radix parity and active community (> 2026-Q3)
- react-native-web reaches production-stable parity with Radix Portal components
- A use case emerges where 3+ shared components would provide measurable value
- The Pareto team adds a third platform (e.g., desktop Electron) where duplication cost is high

## Cross-References

- `packages/ui/README.md` -- stub documentation and rationale
- `agent-os/standards/global/monorepo-conventions.md` -- Stub Packages section
- ADR-0050: React Native adoption technology choices (Tamagui rejected there too)
- ADR-0052: Universal code sharing patterns (hooks/types/validators are shared, not UI)
