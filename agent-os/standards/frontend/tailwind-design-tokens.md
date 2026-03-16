# Tailwind Design Tokens

This project uses CSS variable-based design tokens via shadcn/ui. Always use semantic tokens — never hardcode colors.

## Use semantic tokens, not raw colors

```tsx
// ✅ Semantic tokens — respect light/dark mode automatically
<div className="bg-background text-foreground" />
<div className="bg-card text-card-foreground" />
<p className="text-muted-foreground" />
<div className="border-border" />

// ❌ Raw colors — break dark mode
<div className="bg-white text-black" />
<div className="bg-gray-100" />
```

## Available tokens

| Token | Use for |
|---|---|
| `background` / `foreground` | Page background and primary text |
| `card` / `card-foreground` | Card surfaces |
| `primary` / `primary-foreground` | Primary buttons, CTAs |
| `secondary` / `secondary-foreground` | Secondary buttons, badges |
| `muted` / `muted-foreground` | Subtle text, placeholders, descriptions |
| `accent` / `accent-foreground` | Hover states, highlighted items |
| `destructive` / `destructive-foreground` | Error states, delete actions |
| `border` | All borders |
| `input` | Input field borders |
| `ring-3` | Focus rings |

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

Add to `app/globals.css` as CSS variables in both `:root` and `.dark` blocks. Then register in `tailwind.config.ts` under `theme.extend.colors`. Never add raw hex colors directly to Tailwind config.

## Border radius

Use semantic radius classes, not arbitrary values:

```tsx
rounded-sm   // calc(var(--radius) - 4px)
rounded-md   // calc(var(--radius) - 2px)
rounded-lg   // var(--radius)
```
