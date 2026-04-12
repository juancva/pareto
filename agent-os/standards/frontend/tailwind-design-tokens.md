# Tailwind Design Tokens

This project uses CSS variable-based design tokens via shadcn/ui. Always use semantic tokens — never hardcode colors.

For Incorrect/Correct code pairs and full styling rules, see the shadcn skill's `rules/styling.md` (auto-loaded when `components.json` exists). This standard covers the token reference and customization patterns that the skill does not.

## Use semantic tokens, not raw colors

Use `bg-background`, `text-foreground`, `text-muted-foreground`, etc. Never `bg-white`, `text-black`, `bg-gray-100`. See shadcn skill `rules/styling.md` for comprehensive examples.

## Available tokens

| Token                                    | Use for                                 |
| ---------------------------------------- | --------------------------------------- |
| `background` / `foreground`              | Page background and primary text        |
| `card` / `card-foreground`               | Card surfaces                           |
| `primary` / `primary-foreground`         | Primary buttons, CTAs                   |
| `secondary` / `secondary-foreground`     | Secondary buttons, badges               |
| `muted` / `muted-foreground`             | Subtle text, placeholders, descriptions |
| `accent` / `accent-foreground`           | Hover states, highlighted items         |
| `destructive` / `destructive-foreground` | Error states, delete actions            |
| `border`                                 | All borders                             |
| `input`                                  | Input field borders                     |
| `ring-3`                                 | Focus rings                             |

## Dark mode

Dark mode is handled automatically via CSS variables + `next-themes`. Do NOT write `dark:` variants for the tokens above — they switch automatically.

Only write `dark:` variants for custom classes that don't use these tokens:

```tsx
// ✅ Fine — custom style not covered by tokens
<div className="bg-blue-50 dark:bg-blue-950" />

// ❌ Unnecessary — tokens handle this
<div className="bg-background dark:bg-background" />
```

## Adding new colors

Two steps required for Tailwind v4:

```css
/* Step 1: Define CSS variable in globals.css (both light and dark) */
:root {
  --warning: oklch(0.84 0.16 84);
  --warning-foreground: oklch(0.28 0.07 46);
}
.dark {
  --warning: oklch(0.75 0.18 84);
  --warning-foreground: oklch(0.2 0.05 46);
}

/* Step 2: Register with Tailwind via @theme inline {} (REQUIRED for v4) */
@theme inline {
  --color-warning: var(--warning);
  --color-warning-foreground: var(--warning-foreground);
}
```

Without `@theme inline {}`, Tailwind v4 will not generate utility classes for the custom variable. Never use `tailwind.config.ts` (v4 uses CSS-based config only). All colors use OKLCH notation: `oklch(lightness chroma hue)`.

Available base color palettes for presets: neutral, stone, zinc, mauve, olive, mist, taupe.

## Border radius

One base token drives the full scale. Change `--radius` to restyle all corners globally:

```css
--radius: 0.5rem; /* base */
--radius-sm: calc(var(--radius) * 0.6); /* rounded-sm */
--radius-md: calc(var(--radius) * 0.8); /* rounded-md */
--radius-lg: var(--radius); /* rounded-lg */
--radius-xl: calc(var(--radius) * 1.4); /* rounded-xl */
--radius-2xl: calc(var(--radius) * 1.8); /* rounded-2xl */
--radius-3xl: calc(var(--radius) * 2.2); /* rounded-3xl */
--radius-4xl: calc(var(--radius) * 2.6); /* rounded-4xl */
```

Use semantic radius classes, not arbitrary values.

## NativeWind Token Bridge

In a monorepo, `packages/config/tailwind/tokens.ts` is the single source of truth for design tokens. Both apps import from it.

```ts
// packages/config/tailwind/tokens.ts
export const colors = {
  background: "var(--background)",
  foreground: "var(--foreground)",
  primary: "var(--primary)",
  // ... all semantic tokens
};

export const radius = {
  DEFAULT: "0.5rem",
  sm: "calc(0.5rem * 0.6)",
  // ...
};
```

### Per-app Tailwind config

Each app has its own `tailwind.config.ts` that imports shared tokens:

```ts
// apps/mobile/tailwind.config.ts
import { colors, radius } from "@repo/config/tailwind/tokens";

export default {
  presets: [require("nativewind/preset")],
  theme: { extend: { colors, borderRadius: radius } },
  content: ["./src/**/*.{ts,tsx}"],
};
```

```ts
// apps/web/tailwind.config.ts
import { colors, radius } from "@repo/config/tailwind/tokens";

export default {
  theme: { extend: { colors, borderRadius: radius } },
  content: ["./src/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
};
```

NativeWind uses the `nativewind/preset` to translate Tailwind classes into React Native styles. The token values stay consistent across platforms.
