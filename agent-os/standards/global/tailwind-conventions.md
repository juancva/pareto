# Tailwind CSS Conventions

Utility-first. shadcn as component library. No custom CSS unless Tailwind can't do it.

> **Analogía:** Tailwind es como LEGO — piezas pequeñas que combinas para construir lo que quieras. No necesitas moldear tus propias piezas (CSS custom) — el 99% ya existe. Si creas piezas custom, nadie más sabe dónde están.

## Default Stack

```
Tailwind CSS     → Utility classes for all styling
shadcn/ui        → Pre-built, accessible, customizable components
next-themes      → Dark mode (see theme-dark-mode)
lucide-react     → Icons
tailwind-merge   → Merge conflicting classes (cn() helper)
```

**Rule:** Before writing ANY custom component or CSS, check if shadcn/ui has it. See `platform-first-ui`.

## Utility-First (No Custom CSS)

```tsx
// ❌ BAD — custom CSS file
// styles/card.module.css
.card { background: white; padding: 24px; border-radius: 8px; box-shadow: ... }

// ✅ GOOD — Tailwind utilities
<div className="bg-card p-6 rounded-lg shadow-xs">

// ❌ BAD — @apply in globals (defeats the purpose)
@apply bg-white p-6 rounded-lg shadow-sm;

// ✅ GOOD — if you must extract, use a component
function Card({ children }) {
  return <div className="bg-card p-6 rounded-lg shadow-xs">{children}</div>;
}
```

**When custom CSS is OK:**
- Complex animations (@keyframes)
- Third-party library overrides (map, chart, editor)
- Global resets (already in globals.css from shadcn)
- **Never** for layout, spacing, colors, or typography — Tailwind handles all of these

## The `cn()` Helper

```tsx
// src/lib/utils.ts (shadcn generates this)
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Usage: merge classes without conflicts
<Button className={cn(
  'px-4 py-2',
  isActive && 'bg-primary text-primary-foreground',
  disabled && 'opacity-50 cursor-not-allowed',
  className  // Allow parent to override
)}>
```

**Rule:** Always use `cn()` for conditional classes. Never string concatenation.

## Spacing System

```
Use Tailwind's spacing scale consistently:

p-1  = 4px    → Inline spacing (between icon and text)
p-2  = 8px    → Tight spacing (compact lists)
p-3  = 12px   → Small spacing (within cards)
p-4  = 16px   → Default spacing (most common)
p-6  = 24px   → Medium spacing (card padding, section gaps)
p-8  = 32px   → Large spacing (section padding)
p-12 = 48px   → XL spacing (page sections)
p-16 = 64px   → Hero/header padding
```

```tsx
// ❌ BAD — arbitrary values break the system
<div className="p-[13px] gap-[7px] mt-[22px]">

// ✅ GOOD — stick to the scale
<div className="p-3 gap-2 mt-6">
```

**Rule:** Avoid arbitrary values `[Xpx]`. If Tailwind's scale doesn't have what you need, the nearest value is fine. Pixel-perfect doesn't matter as much as consistency.

## Responsive Utilities

```tsx
// Mobile-first: base → sm → md → lg → xl
<div className="
  px-4 py-8           /* Mobile */
  md:px-8 md:py-12    /* Tablet */
  lg:px-16 lg:py-16   /* Desktop */
">

// Stack → Side by side
<div className="flex flex-col gap-4 md:flex-row md:gap-6">

// Grid: 1 → 2 → 3 columns
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

// Show/hide
<nav className="hidden md:flex">Desktop nav</nav>
<button className="md:hidden">Menu</button>
```

See `responsive-design-patterns` for full responsive patterns.

## Color Tokens (Never Hardcode)

```tsx
// ❌ BAD — hardcoded colors break dark mode
<div className="bg-white text-black border-gray-200">
<span className="text-gray-500">
<button className="bg-blue-500 text-white">

// ✅ GOOD — semantic tokens (auto-adapt to dark mode)
<div className="bg-background text-foreground border-border">
<span className="text-muted-foreground">
<button className="bg-primary text-primary-foreground">
```

See `theme-dark-mode` for the full color token map.

## Common Patterns

### Container

```tsx
// Page container: centered, max-width, responsive padding
<div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
```

### Flex Layouts

```tsx
// Horizontal center
<div className="flex items-center justify-center">

// Space between (nav, header)
<div className="flex items-center justify-between">

// Stack with gap
<div className="flex flex-col gap-4">
```

### Truncation

```tsx
// Single line truncate
<p className="truncate">Long text here...</p>

// Multi-line clamp (2 lines)
<p className="line-clamp-2">Long text that wraps to max 2 lines...</p>
```

### Focus Visible (Accessibility)

```tsx
// Tailwind default focus ring
<button className="focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">

// shadcn components include this by default — don't override it
```

## Anti-Patterns

| Pattern | Problem | Fix |
|---------|---------|-----|
| `style={{ padding: '16px' }}` | Inline styles bypass Tailwind | Use `className="p-4"` |
| `@apply` in CSS files | Defeats utility-first purpose | Use component extraction |
| `bg-white` / `text-black` | Breaks dark mode | Use `bg-background` / `text-foreground` |
| `p-[13px]` arbitrary values | Breaks spacing scale | Use nearest Tailwind value |
| `className="..."` string concat | Class conflicts | Use `cn()` helper |
| Custom color hex in className | Not in design system | Define in CSS variables |

## Rules

- **Utility-first** — no custom CSS unless Tailwind can't do it (animations, 3rd-party)
- **`cn()` for conditional classes** — never string concatenation
- **Semantic color tokens** — never `bg-white`, always `bg-background`
- **Tailwind spacing scale** — no arbitrary `[Xpx]` values
- **Mobile-first responsive** — base = mobile, `md:` = tablet, `lg:` = desktop
- **shadcn components first** — don't rebuild what exists (see `platform-first-ui`)
- **No @apply** — extract to a React component instead
- See also: `theme-dark-mode` for CSS variables and color tokens
- See also: `responsive-design-patterns` for mobile-first patterns
- See also: `platform-first-ui` for component selection (shadcn > custom)
- See also: `typography-spacing-system` for font sizes and vertical rhythm
