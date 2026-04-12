---
ID: ADR-0053
TITLE: Overlay Component Consistency
AI_CONTEXT: Load when modifying Sheet, Drawer, Dialog, or AlertDialog components, or when adding new overlay patterns
DEPENDENCIES:
  - decisions/0026-design-first-workflow.md
---

# 0053. Overlay Component Consistency

**Date:** 2026-04-03
**Status:** accepted

## Context and Problem Statement

The project's overlay components (Sheet, Drawer, Dialog, AlertDialog) had inconsistent styling: different backdrop opacities (10% to 80%), different title typography (some missing size classes entirely), close buttons after children in DOM order (a11y issue), and no documented rules for when to use each overlay type in sidebar layouts. This caused the audit log detail sheet to render with excessive empty space, invisible backdrop, and no title hierarchy.

## Considered Options

- **Standardize all overlays to a consistent pattern** with documented rules for sizing, backdrop, typography, and sidebar layout behavior
- **Keep shadcn defaults** and override per-component as needed, accepting inconsistency as the cost of staying closer to upstream

## Decision Outcome

**Chosen:** Standardize all overlays to a consistent pattern.

All four overlay components now share:

- Backdrop: `bg-black/50` with no blur, `duration-100` fade transition
- Title: `text-base font-semibold leading-none tracking-tight`
- Close button: before children in DOM for a11y focus order (WCAG 2.4.3)
- Header/Footer padding: `px-4 pt-4` / `px-4 pb-4` (no full `p-4` to avoid double spacing with parent `gap-4`)
- Dialog/AlertDialog vertical position: `top-[45%]` (optical center, not geometric `top-1/2`)

Sidebar layout rule: Right Sheet is the default overlay for detail views in sidebar-based portals (admin, user portal, dashboard). Full-width on mobile (`!w-full sm:max-w-lg`).

### Consequences

- All overlays are visually consistent across the app, reducing design drift
- New enforcement checks (#11 content-fit, #12 backdrop contrast, #13 description rows) catch violations automatically
- Deviates from shadcn upstream defaults (backdrop was `bg-black/80` for Dialog, `bg-black/10` for Sheet; vertical position was `top-1/2`); future shadcn updates may conflict
- The `!w-full` override for mobile full-width is a specificity hack; a `fullWidth` prop would be cleaner (tracked as future improvement)
- `top-[45%]` is a Tailwind arbitrary value, not a design token; it is a layout-specific value where no standard scale value fits (same category as `max-w-[65ch]`)

## Amendment: ResponsiveDialog and Drawer Guidance (2026-04-03)

### ResponsiveDialog Pattern

Added `components/responsive-dialog.tsx` as a composite component wrapping Dialog (desktop) and Drawer bottom (mobile). Uses `useIsMobile` from `hooks/use-mobile.ts` (768px breakpoint, matches Tailwind `sm:`). This follows the official shadcn recommendation for responsive overlay patterns.

First consumer: `auth-modal.tsx`. AlertDialog-based confirmations are NOT migrated to ResponsiveDialog (AlertDialog works well at all breakpoints without responsive treatment).

### Bottom Drawer and Right Drawer vs Sheet

Codified the distinction in the `modal-sheet-drawer-patterns` standard:

- **Bottom Drawer**: mobile-native touch patterns (action sheets, quick-adjust controls, snap points)
- **Right Drawer**: dismissible panels where swipe-to-dismiss is desired (lighter commitment than Sheet)
- **Right Sheet**: persistent panels in sidebar-based layouts (no drag gesture expected; standard default for admin/portal)

### AlertDialog Sizing

`AlertDialogContent size="default"` (scales to `sm:max-w-lg` with left-aligned text) is the standard for ALL confirmation dialogs, including simple yes/no. `size="sm"` (320px, centered text, grid footer) was tested but reverted: the centered iOS-style layout feels out of place in desktop admin panels. Reserve `size="sm"` only for mobile-only surfaces if ever needed.

### Typography Reference

Added a comprehensive typography table to the standard covering 9 element types inside overlays (title, description, body, form labels, code blocks, section subheadings, error messages, muted helper text). All derive from existing design tokens; no new typography classes introduced.
