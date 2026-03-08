# Interactive State Completeness

For async data states (loading, error, empty, success), see `async-ui-states`.

## Required States (per interactive element)

| State | Rule |
|-------|------|
| Disabled | Grayed out + `cursor: not-allowed` + tooltip explaining WHY disabled |
| Loading | Spinner or skeleton replacing content |
| Error | Red border/text + error message |
| Mobile touch | **44px minimum** touch target |
| Keyboard nav | `focus-visible` (not `focus`) for keyboard-only focus rings; tab order + Enter/Space activation |

## Dialog Accessibility Rule

```tsx
// EVERY DialogContent/SheetContent must have both title + description
<DialogContent>
  <DialogTitle>Edit Profile</DialogTitle>
  <DialogDescription className="sr-only">
    Form to update your profile information
  </DialogDescription>
  {/* content */}
</DialogContent>

// If title is visual only (no visible heading), use sr-only
<DialogTitle className="sr-only">Action Menu</DialogTitle>
```

## Rules

- 44px minimum touch target for all interactive elements
- `focus-visible` (not `focus`) for keyboard-only focus rings
- Disabled buttons: show tooltip explaining WHY disabled
- Character counter: show only when `length > 0` OR `length >= 80% maxLength`
- Skip-to-content link as first focusable element in main layouts
- See `accessibility-baseline` for full a11y checklist (images, forms, contrast, keyboard nav, screen readers)
- See `modal-sheet-drawer-patterns` for Dialog/Sheet a11y implementation details
