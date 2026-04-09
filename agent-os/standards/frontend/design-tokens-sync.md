# Design Tokens Sync (Web + Mobile)

Three files form the token contract. A new semantic token must land in all three or the platforms drift.

## The Three Files

| File | Role |
|------|------|
| `apps/web/app/globals.css` | CSS custom properties (`:root` / `.dark`) -- web SSoT |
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

1. Add CSS vars to `apps/web/app/globals.css`:
   ```css
   :root { --info: oklch(0.6 0.15 250); --info-foreground: oklch(0.985 0 0); }
   .dark { --info: oklch(0.55 0.18 250); --info-foreground: oklch(0.985 0 0); }
   ```
2. Register in `@theme inline` block in `globals.css`:
   ```css
   --color-info: var(--info);
   --color-info-foreground: var(--info-foreground);
   ```
3. Add to `packages/config/tailwind/tokens.ts` in both `light` and `dark` objects:
   ```ts
   info: "oklch(0.6 0.15 250)",
   infoForeground: "oklch(0.985 0 0)",
   ```
4. Add to `apps/mobile/tailwind.config.ts` under `theme.extend.colors`:
   ```ts
   info: { DEFAULT: tokens.light.info, foreground: tokens.light.infoForeground },
   ```

Skip any of these four steps and one platform silently uses a fallback or undefined color.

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

## Rules

- Every new semantic color token must be added to all three files atomically
- `packages/config/tailwind/tokens.ts` uses camelCase keys; mobile config maps to Tailwind naming
- Dark mode on mobile requires explicit `dark:` className variants -- no automatic CSS var swap
- Never hardcode OKLCH values in the mobile config directly -- always reference from tokens
- `tokens.radius` is the base radius (0.625rem); scale multipliers applied via `calc()` in web CSS only
