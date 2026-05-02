---
ID: ADR-0070
TITLE: Sticky Marketing Navbar with On-Scroll Border
AI_CONTEXT: Load when implementing or modifying the marketing navbar, or deciding between sticky vs static positioning for top navigation
DEPENDENCIES: []
---

# 0070. Sticky Marketing Navbar with Permanent Border

**Date:** 2026-04-12
**Status:** accepted

## Context and Problem Statement

The Blueprint marketing navbar (`Navbar2`, exported as `Navbar`) was static-positioned, scrolling off-screen on long-form pages like `/legal/terms`, `/docs`, `/changelog`, and `/features`. Users lost access to navigation and CTAs (Log in / Sign up) after scrolling a few hundred pixels — a known UX regression on content-heavy pages.

## Considered Options

- **Sticky with on-scroll border (chosen)** — `sticky top-0 z-50 bg-background/95 backdrop-blur-sm` base classes plus `border-b border-border/40` conditionally applied via a `useScrolled()` hook. Border appears only when the user scrolls past 10px.
- **Sticky with permanent border** — Same classes but border always visible. Simpler (no JS) but adds visual noise at the top of the page where no separation is needed.
- **Static (status quo)** — Navbar scrolls with the page.

## Decision Outcome

**Chosen:** Sticky with on-scroll border — matching the pattern used by Linear, Stripe, and Notion. The border serves a functional purpose (separating nav from content sliding underneath), so it only appears when that content exists. The `useScrolled()` hook (`lib/hooks/use-scrolled.ts`) uses a passive scroll listener, syncs on mount for scroll restoration, and is reusable across the project. The overhead is minimal (one boolean state, one event listener).

### Consequences

- All marketing pages (`/`, `/features`, `/pricing`, `/docs`, `/changelog`, `/support`, `/legal/*`) get sticky nav via the single shared `Navbar2` component.
- `border-border/40` respects the semantic token system and dark mode automatically.
- No per-page or per-layout changes needed; one edit to `navbar2.tsx:80` covers the entire marketing surface.
- `useScrolled()` hook (`lib/hooks/use-scrolled.ts`) is reusable for any scroll-dependent UI behavior (sidebar, floating CTAs, back-to-top buttons).
