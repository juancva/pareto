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

## Future

This package is a placeholder. If a use case emerges for truly shared UI primitives (e.g., a headless component library), this is where they would go. Until then, keep components platform-specific.
