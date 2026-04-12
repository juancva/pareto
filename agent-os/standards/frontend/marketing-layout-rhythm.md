---
title: Marketing layout vertical rhythm parity
domain: frontend
tech: [tailwindcss, nextjs]
severity: should-fix
applies_to: marketing/landing pages with Navbar + Footer
---

# Marketing layout vertical rhythm parity

## Rule

In marketing layouts, the Navbar and Footer root vertical padding (`py-*`) must have a ratio between **1:1 and 1:3**. Anything beyond 1:3 looks like dead space and breaks visual hierarchy.

## Why

Shadcnblocks (and most third-party block libraries) ship Footer components with `py-20` (80px) under the assumption that the navbar is also `py-20`. Most project navbars are compact (`py-4` = 16px) for SaaS landing pages. Result: 1:5 ratio, which produces ~80px of perceived empty space below the footer that the user reads as a bug.

The fix is not to remove the footer padding (it is needed for breathing room with the sticky-footer wrapper) but to scale it to the navbar.

## Recommended ratios

| Navbar py      | Footer py          | Use case                     |
| -------------- | ------------------ | ---------------------------- |
| `py-3` (12px)  | `py-6` to `py-8`   | Ultra-compact SaaS           |
| `py-4` (16px)  | `py-8` to `py-10`  | **Default for SaaS landing** |
| `py-6` (24px)  | `py-10` to `py-12` | Standard marketing           |
| `py-8` (32px)  | `py-12` to `py-16` | Spacious editorial           |
| `py-12` (48px) | `py-16` to `py-20` | Hero-driven sites            |
| `py-20` (80px) | `py-20` to `py-24` | Default shadcnblocks pairing |

## Footer asymmetry is intentional, not a bug

Marketing footers SHOULD have more breathing room than the navbar. Industry convention (Linear, Vercel, Stripe, Notion, Shopify) uses footer:navbar ratios of 1:1.5 to 1:3. Reasons:

1. **Footer is the visual ending** of the page recorrido. It needs presence to feel like closure, not a sudden cut.
2. **Footer has more content density** (multi-column links, social, copyright row, legal). Tight padding makes it feel cluttered.
3. **Navbar must be compact** to stay "out of the way" and maximize content area above the fold.

A footer with the SAME padding as the navbar feels apretado and breaks marketing-page hierarchy. Do NOT chase pixel-perfect symmetry between header and footer; chase the 1:1.5–1:3 ratio.

## Do NOT refactor vendor block internals to force symmetry

Shadcnblocks (and similar registries) ship footers with an inner divider row (`mt-8 border-t py-8`) that semantically separates the column block from the copyright row. This row IS the section separator. Removing or zeroing its padding to force exact symmetry with the navbar:

- Breaks the `protect-prebuilt-code` rule (vendor code is read-only beyond styling/wrappers)
- Loses the `border-t` semantic separator between footer columns and legal row
- Makes registry updates painful

If you need a radically different footer (compact one-liner, minimal Apple-style), build a custom footer component, do not patch the vendor block.

## Critical: account for inner row padding

Footer block components from shadcnblocks usually contain a divider row (copyright + legal links) with its own `mt-8` + `py-8` (32px top margin + 32px top + 32px bottom). This adds ~96px below the main footer columns BEFORE the root `py-*` is even applied.

When sizing the footer root padding, **only count what is missing** to reach navbar parity. If navbar is `py-4` (16px), the footer root should also be `py-4` so total below copyright = 32px (inner) + 16px (root) = 48px, not 32 + 80 = 112px.

Default rule of thumb: **footer root `py-*` = navbar root `py-*`** when the footer has a divider row. The divider row supplies the extra breathing room.

## Detection

When editing a marketing layout file:

```bash
# extract navbar py-*
grep -oE 'py-[0-9]+' components/marketing/navbar*.tsx | head -1
# extract footer py-*
grep -oE 'py-[0-9]+' components/marketing/footer*.tsx | head -1
# compute ratio
```

If `max / min > 3`, the rhythm is broken.

## Sticky-footer interaction

The standard sticky-footer wrapper (`<div className="flex min-h-svh flex-col"> + <main className="flex-1">`) only handles the _gap between main and footer_ on short pages. It does NOT control internal footer padding. Both must be set:

1. Wrapper for sticky positioning
2. Balanced `py-*` for visual rhythm

## When to override

Add `{/* ds-exception: rhythm intentional */}` on the Footer JSX root if the asymmetry is intentional (rare: e.g., a footer with embedded newsletter form that needs extra breathing room).

## Origin

2026-04-06 Blueprint landing page incident: footer was `py-20` while navbar was `py-4` (1:5 ratio). User identified ~80px dead space below the footer at viewport 1512x788. Intermediate fix `py-10` (1:2.5) was still too much because the inner divider row already adds `py-8`. Final fix: `py-4` (1:1 ratio), letting the inner row handle internal breathing. See `feedback-visual-qa-must-read-screenshots.md`.

## Navbar-to-content gap (double-padding gotcha)

The Navbar component already has internal vertical padding (`py-4` = 16px top + 16px bottom). When the `<main>` element below it also uses `py-*`, the visible gap between the Navbar bottom edge and the first content element is the **sum** of both:

```
Visible gap = Navbar bottom py + main top py

Example: Navbar py-4 (16px bottom) + main py-8 (32px top) = 48px gap
Example: Navbar py-4 (16px bottom) + main py-10 (40px top) = 56px gap  <-- too much
```

**Rule: never use `py-*` on `<main>` in layouts with a Navbar. Use split padding instead.**

```tsx
// WRONG: py-8 produces 16px (navbar bottom) + 32px (main top) = 48px gap
// AND also adds 32px between main content and footer (double bottom waste)
<main className="flex-1 mx-auto max-w-2xl px-6 py-8">

// CORRECT: control top and bottom independently
<main className="flex-1 mx-auto max-w-2xl px-6 pt-8 pb-16">
//                                                   ^^^^^   ^^^^^^
//                                                   top     bottom (footer breathing room)
```

### Recommended values for reading-page layouts (`max-w-2xl`, `max-w-prose`)

| Navbar py | Recommended main pt | Total visible gap | Use case                   |
| --------- | ------------------- | ----------------- | -------------------------- |
| `py-3`    | `pt-6`              | 36px              | Ultra-compact              |
| `py-4`    | `pt-8`              | 48px              | **Default (correct)**      |
| `py-6`    | `pt-10`             | 58px              | Standard marketing         |
| `py-8`    | `pt-12`             | 64px              | Spacious editorial         |

Bottom padding (`pb-*`) on `<main>` is independent: use `pb-16` for layouts with a sticky-footer to give breathing room before the Footer starts.

### Why this matters

A page with `Navbar py-4` + `main py-10` produces a **56px gap** that looks like the Navbar is floating away from the content. Users read it as broken layout. The correct total gap for a reading-page is 48px (Navbar `py-4` + main `pt-8`), matching the whitespace rhythm of editorial sites like Stripe Docs, Linear Docs, and Supabase Docs.

### Origin

2026-04-12 Blueprint legal pages: initial `main py-10` with `Navbar py-4` produced visible 56px gap. Fixed to `pt-8 pb-16`. Captured after user noticed the spacing felt wrong on `/legal/terms`.

## Companion standards

- `frontend/tailwind-v4-container` — required for marketing pages on Tailwind v4
- `frontend/spacing-scale` — overall spacing rhythm
