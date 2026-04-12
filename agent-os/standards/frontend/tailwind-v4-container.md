---
title: Tailwind v4 container utility override
domain: frontend
tech: [tailwindcss, nextjs]
severity: critical
applies_to: any project on Tailwind CSS v4+
---

# Tailwind v4 container utility override

## Rule

When a project uses Tailwind CSS v4 (`@import "tailwindcss"`), `app/globals.css` MUST declare an explicit `@utility container` block that restores v3 auto-center + max-width behavior. Without it, every element using `className="container"` will glue to the left edge of the viewport.

## Required snippet

```css
/* Tailwind v4: the default `container` utility no longer auto-centers or auto-pads.
   Restore v3 behavior so navbars, heroes, and marketing sections sit centered. */
@utility container {
  margin-inline: auto;
  padding-inline: 1rem;
  width: 100%;
  @media (min-width: 640px) {
    max-width: 640px;
    padding-inline: 1.5rem;
  }
  @media (min-width: 768px) {
    max-width: 768px;
  }
  @media (min-width: 1024px) {
    max-width: 1024px;
    padding-inline: 2rem;
  }
  @media (min-width: 1280px) {
    max-width: 1280px;
  }
  @media (min-width: 1536px) {
    max-width: 1536px;
  }
}
```

## Why

Tailwind v4 removed the v3 default `container` utility. The shadcn/ui preset does NOT add it back. Components installed from shadcn, shadcnblocks, or any registry that uses `<div className="container">` (navbars, heros, footers, marketing sections) will render full-width with their content glued to `x=0`.

`margin-inline: auto` alone does nothing without an explicit `max-width`: a 100%-wide div has no spare horizontal space to distribute, so `auto` collapses to 0. The breakpoint-specific `max-width` values are what actually create the centered column.

## Detection

```bash
rg '@utility container' app/globals.css || echo "MISSING container utility override"
```

## Sticky-footer companion pattern

Marketing/landing layouts should also wrap in a sticky-footer flex column so the footer stays at the viewport bottom on short pages:

```tsx
// app/(marketing)/layout.tsx
return (
  <div className="flex min-h-svh flex-col">
    <Navbar />
    <main className="flex-1">{children}</main>
    <Footer />
  </div>
);
```

## When NOT to apply

- Tailwind CSS v3 projects (default container still auto-centers).
- Projects with no `className="container"` anywhere (custom `max-w-* mx-auto` wrappers everywhere).

## Origin

2026-04-06 Blueprint landing page incident: navbar wordmark and hero glued to viewport left edge across multiple `/visual-qa` and `/frontend-review` runs. See feedback memory `feedback-validate-visual-changes-before-claiming-done` and `feedback-visual-qa-must-read-screenshots`.
