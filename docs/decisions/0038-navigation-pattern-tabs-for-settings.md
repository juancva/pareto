---
ID: ADR-0038
TITLE: Navigation Pattern for Settings Pages
AI_CONTEXT: Load when building settings pages, account pages, or deciding between sidebar sub-items and Tabs for section navigation
DEPENDENCIES:
  - decisions/0026-design-first-ui-workflow.md
ticket:
---

# 0038. Navigation Pattern for Settings Pages

**Date:** 2026-03-29
**Status:** accepted

## Context and Problem Statement

During Phase 4A design research for Account/Header UI, we needed to decide how users navigate between settings sections (Profile, Security, Sessions, Danger Zone). The app shell already uses sidebar-07 as primary navigation. The question was whether settings sections should be sidebar sub-items, Tabs inside the page, a secondary sidebar, or a dialog overlay.

We evaluated four patterns across mobile UX (tap counts), scalability (section growth), wayfinding, and reference app implementations.

## Considered Options

- **Tabs inside the page** (Vercel, Supabase Dashboard pattern): Account is one flat sidebar item. Tabs handle section switching inside `/account`. 2-tap mobile access (hamburger + tab). Scales to ~8 sections.
- **Sidebar sub-items** (Linear pattern): Account expands to show Profile, Security, Sessions as collapsible children. 3-tap mobile access (hamburger + expand + item). Saturates sidebar with global items.
- **Secondary sidebar** (GitHub, Stripe pattern): Dedicated sidebar inside the content area for settings navigation. Appropriate for 10+ categories. Overkill for 4 sections.
- **Dialog overlay** (Slack, Notion, sidebar-13 pattern): Settings open as a modal with internal sidebar. Not deep-linkeable. Not suitable for frequent access.

## Decision Outcome

**Chosen:** Tabs inside the page.

Account is a single flat item in the sidebar. Inside `/account`, a Tabs component provides section navigation (Profile, Security, Sessions, Danger Zone). This keeps the global sidebar clean (1 item, not 5), gives mobile users 2-tap access, and scales to ~8 sections before needing a different pattern.

Sidebar sub-items are reserved for data-driven hierarchies where items are dynamic records (e.g., Projects > Project A, Project B).

### Consequences

- Settings sections are accessible in 2 taps on mobile (vs 3 for sub-items)
- Global sidebar stays clean regardless of how many settings sections a fork adds
- Deep-linking to a specific tab requires explicit `?tab=` query param (not default). Use nuqs (ADR-0042) from day one in boilerplate.
- Forks with 10+ settings categories should upgrade to secondary sidebar pattern
- Standard documented at `agent-os/standards/frontend/navigation-patterns.md` with decision matrix for all 4 patterns

### Danger Zone Placement (amendment, 2026-03-29)

Danger Zone (destructive actions like account deletion, data reset) is NOT a tab. Placing destructive actions as a tab peer of Profile/Security gives them equal visual weight, encouraging accidental navigation. GitHub, Vercel, and AWS place Danger Zone at the bottom of a relevant tab (typically the primary tab).

**Rule:** Danger Zone is a red-bordered Card section at the bottom of the primary tab (Profile for Account, General for Admin). It is never a tab in the tab row. All Danger Zone actions require re-authentication (password re-entry) before the destructive AlertDialog confirms.
