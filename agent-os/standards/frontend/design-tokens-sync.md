# Design Tokens Sync (Web + Mobile)

Always add every new semantic color token to all three files atomically: `globals.css`, `packages/config/tailwind/tokens.ts`, and `apps/mobile/tailwind.config.ts`. Skipping any one causes a platform to silently use a fallback or undefined color.

## The Three Files

| File | Role |
|------|------|
| `apps/web/app/globals.css` | CSS custom properties (`:root` / `.dark`): web SSoT |
| `packages/config/tailwind/tokens.ts` | TypeScript OKLCH values shared by both platforms |
| `apps/mobile/tailwind.config.ts` | Manual mapping from tokens into NativeWind theme |

## Token flow

```
globals.css (CSS vars)
      |
      v (extract values manually)
packages/config/tailwind/tokens.ts (OKLCH strings, TypeScript)
      |
      v (imported as)
apps/mobile/tailwind.config.ts   --> NativeWind resolves at build time
```

Web reads CSS variables at runtime (dark mode via class swap). Mobile reads the `tokens.light.*` values statically at build time -- NativeWind v4 does not support CSS custom properties at runtime.

## Dark mode on mobile

NativeWind v4 dark mode uses `dark:` variants compiled by the React Native Appearance API. The token values in `tailwind.config.ts` are LIGHT mode only. Add `dark:` variants manually in className:

```tsx
<View className="bg-background dark:bg-background" />
```

Because NativeWind reads the `tokens.light.*` values statically, dark mode requires explicit `dark:` variants per component. There is no automatic CSS variable swap on mobile.

## Adding a new token

When adding a new semantic token (example: `info` and `info-foreground`):

```css
/* GOOD: all three files updated atomically */

/* Step 1 — apps/web/app/globals.css */
:root { --info: oklch(0.6 0.15 250); --info-foreground: oklch(0.985 0 0); }
.dark { --info: oklch(0.55 0.18 250); --info-foreground: oklch(0.985 0 0); }

/* Step 2 — @theme inline block in globals.css */
--color-info: var(--info);
--color-info-foreground: var(--info-foreground);
```

```ts
// GOOD: Step 3 — packages/config/tailwind/tokens.ts (both light and dark)
info: "oklch(0.6 0.15 250)",
infoForeground: "oklch(0.985 0 0)",

// GOOD: Step 4 — apps/mobile/tailwind.config.ts
info: { DEFAULT: tokens.light.info, foreground: tokens.light.infoForeground },
```

```ts
// BAD: token added to globals.css but not to tokens.ts or mobile config
// Result: mobile renders undefined color, web works fine — silent cross-platform drift
```

## Mapping convention in mobile config

Mobile uses explicit color structure under `theme.extend.colors`. The pattern:

```ts
// Flat token (no foreground variant)
border: tokens.light.border,

// Token with DEFAULT + foreground
card: {
  DEFAULT: tokens.light.card,
  foreground: tokens.light.cardForeground,
},

// Hyphenated sub-namespace (kebab key required)
"sidebar-primary": {
  DEFAULT: tokens.light.sidebarPrimary,
  foreground: tokens.light.sidebarPrimaryForeground,
},
```

## Source reference

- Tokens file: `packages/config/tailwind/tokens.ts` (OKLCH strings)
- Mobile config: `apps/mobile/tailwind.config.ts` (imports `@blueprint/config/tailwind/tokens`)
- Web globals: `apps/web/app/globals.css`

## When NOT to apply

- Utility classes that are not semantic tokens (e.g., custom spacing, arbitrary values) do not need the 3-file sync.
- If a token is web-only by design, document that explicitly in a comment in `tokens.ts` and skip the mobile config step.

## Rules

- Every new semantic color token must be added to all three files atomically
- `packages/config/tailwind/tokens.ts` uses camelCase keys; mobile config maps to Tailwind naming
- Dark mode on mobile requires explicit `dark:` className variants: no automatic CSS var swap
- Never hardcode OKLCH values in the mobile config directly: always reference from tokens
- `tokens.radius` is the base radius (0.625rem); scale multipliers applied via `calc()` in web CSS only

## See also

- `frontend/expo-app-src-layout` (tailwind.config.ts content glob must target `./src/**/*`)
- `frontend/expo-tailwind-setup` (NativeWind v4 setup and known limitations)
- `agent-os/standards/global/cross-platform-development.md` (platform file pair rules)
