# @blueprint/ui

## UI Component Strategy

Blueprint uses **different component libraries per platform** with **shared design tokens**.

| Layer | Web (`apps/web/`) | Mobile (`apps/mobile/`) |
|-------|------------------|------------------------|
| Components | shadcn/ui (Radix + DOM) | react-native-reusables (RN primitives) |
| Styling | Tailwind CSS v4 | NativeWind v4 (Tailwind CSS v3) |
| Tokens | CSS custom properties in `globals.css` | NativeWind reads same Tailwind config |
| Token source | `@blueprint/config/tailwind/tokens` | `@blueprint/config/tailwind/tokens` |

## Why Not Share Components?

Web components use DOM elements (`<div>`, `<button>`, `<input>`) that do not exist in React Native. Mobile components use RN primitives (`<View>`, `<Pressable>`, `<TextInput>`). Cross-platform component libraries (Tamagui, Dripsy) add abstraction overhead and limit access to platform-native APIs.

**The correct pattern:** share design tokens and business logic (hooks, validators, types), NOT UI components.

## Where Components Live

- **Web:** `apps/web/components/` (shadcn/ui in `components/ui/`, custom in root)
- **Mobile:** `apps/mobile/src/components/` (react-native-reusables in `components/ui/`)
- **Shared tokens:** `packages/config/tailwind/tokens.ts`

## Status: Intentional Stub

This package is an **intentional stub** -- it is not WIP or forgotten. The decision to keep it empty is recorded in ADR-0060 (`docs/decisions/0060-packages-ui-stub-vs-real.md`).

The stub reserves the `@blueprint/ui` namespace for future use. If a viable cross-platform primitive layer emerges (e.g., Tamagui v2 with full RN + DOM parity, or react-native-web maturing), components would move here. Until then, keep components platform-specific and share only tokens and logic.

See also: `agent-os/standards/global/monorepo-conventions.md` (Stub Packages section).
