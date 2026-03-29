---
TITLE: "bg-black overlay exception in design system"
AI_CONTEXT: "Load when reviewing components/ui/ for hardcoded colors. bg-black/{opacity} is acceptable for overlay backdrops."
DEPENDENCIES:
  - "../../architecture/standards/design-system-enforcement.md"
TECH:
  - frontend
---

# bg-black Overlay Exception

`bg-black/{opacity}` is an acceptable pattern for overlay/backdrop elements (dialog, sheet, alert-dialog).

## Why not use semantic tokens?

- `bg-foreground/{opacity}` is WRONG in dark mode: `foreground` in dark theme is light (oklch 0.985), creating a whitish overlay instead of darkening the backdrop
- Overlays must darken content in both themes; black is the universal constant for this
- This is the standard shadcn/ui upstream pattern

## Affected files

- `components/ui/alert-dialog.tsx` (overlay)
- `components/ui/dialog.tsx` (overlay)
- `components/ui/sheet.tsx` (overlay)

## Rule update

The `design-system-enforcement` rule (global) has been updated with this exception. Future reviews should not flag `bg-black/{opacity}` in overlay contexts.

## Discovered

2026-03-29, during Phase 3.5 post-migration audit.
