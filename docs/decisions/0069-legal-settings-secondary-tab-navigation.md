---
ID: ADR-0069
TITLE: Legal Settings Secondary Tab Navigation
AI_CONTEXT: Load when adding navigation between multiple pages within a single settings tab panel
DEPENDENCIES: []
---

# 0069. Legal Settings Secondary Tab Navigation

**Date:** 2026-04-12
**Status:** accepted

## Context and Problem Statement

The Legal settings tab renders two rich-text editors (Terms of Service and Privacy Policy) stacked vertically. As content grows, scrolling through two long editors to reach the second one creates a poor admin UX. The question was how to add navigation between the two pages without cluttering the global sidebar or adding a full secondary sidebar.

## Considered Options

- **Secondary underline tabs inside the Legal panel** — nested `<Tabs variant="line">` within the `<TabsContent value="legal">` panel, URL state via `?subtab=`
- **Sidebar sub-items** — add nested sub-items under "App settings" in the global sidebar
- **Keep stacked** — both editors visible simultaneously with no navigation

## Decision Outcome

**Chosen:** Secondary underline tabs — They follow the "sidebar for global nav, tabs for section nav" principle already established in the design system. Sidebar sub-items would pollute global navigation with page-level concerns. Stacking long rich-text editors degrades UX as content grows.

### Consequences

- Settings panels with 2-5 sub-pages now have a reusable pattern: `variant="line"` + `flex-none` + `data-active:border-transparent data-active:bg-transparent` on triggers
- URL state (`?subtab=`) makes each sub-page deep-linkable and preserves navigation state on reload
- `clearOnDefault: true` keeps URLs clean (only `?subtab=privacy` appears; the default never shows)
- The minor cosmetic issue of `?subtab=privacy` persisting in the URL when switching to other top-level tabs was accepted as a proportionate trade-off (avoids coupling subtab state cleanup to the parent component)
- Implementation detail documented in `agent-os/standards/frontend/content-area-layout.md` Section 2 "Secondary tabs"
