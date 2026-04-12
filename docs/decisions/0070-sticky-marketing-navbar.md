---
ID: ADR-0070
TITLE: Sticky Marketing Navbar with Permanent Border
AI_CONTEXT: Load when implementing or modifying the marketing navbar, or deciding between sticky vs static positioning for top navigation
DEPENDENCIES: []
---

# 0070. Sticky Marketing Navbar with Permanent Border

**Date:** 2026-04-12
**Status:** accepted

## Context and Problem Statement

The Blueprint marketing navbar (`Navbar2`, exported as `Navbar`) was static-positioned, scrolling off-screen on long-form pages like `/legal/terms`, `/docs`, `/changelog`, and `/features`. Users lost access to navigation and CTAs (Log in / Sign up) after scrolling a few hundred pixels — a known UX regression on content-heavy pages.

## Considered Options

- **Sticky with permanent border** — `sticky top-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border/40` on the `<section>` root. Zero JS, always visible.
- **Sticky with JS-triggered border on scroll** — Add `border-b` class via a `scroll` event listener or `useScrollPosition()` hook, so the border only appears after scrolling past the fold.
- **Static (status quo)** — Navbar scrolls with the page.

## Decision Outcome

**Chosen:** Sticky with permanent border — matching the pattern used by Vercel, shadcn/ui docs, and other modern SaaS products. The `border-border/40` token (40% opacity) is subtle enough that it does not look heavy at the top of the page, and the implementation requires zero JavaScript. The JS-triggered approach adds complexity (a hook, a scroll listener, hydration timing) for negligible visual gain.

### Consequences

- All marketing pages (`/`, `/features`, `/pricing`, `/docs`, `/changelog`, `/support`, `/legal/*`) get sticky nav via the single shared `Navbar2` component.
- `border-border/40` respects the semantic token system and dark mode automatically.
- No per-page or per-layout changes needed; one edit to `navbar2.tsx:80` covers the entire marketing surface.
