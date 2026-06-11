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
| Cursor affordance | Every clickable element shows `cursor: pointer` on hover. Comes from the global base layer (see below), NOT per-component classes |

## Cursor Affordance (Tailwind v4 gotcha)

Tailwind v4 preflight removed the v3 default `button { cursor: pointer }`, and shadcn/ui followed (its `Button` has no `cursor-pointer`). Links (`<a>`) keep the hand cursor from the browser; buttons silently lose it. The fix is ONE global rule in `globals.css` `@layer base`:

```css
button:not(:disabled),
[role="button"]:not(:disabled) {
  cursor: pointer;
}
```

Rules:

- NEVER add `cursor-pointer` per component to patch a missing hand cursor on a `<button>`/`<a>`; if one shows the arrow, the real bug is a missing base-layer rule in the fork, or the markup is a `<div onClick>` (see `accessibility-baseline`).
- Clickable non-button elements must be real `<button>`/`<a>` or carry `role="button"` (which the base rule also covers).
- ALLOWED exception: explicit `cursor-pointer` on interactive elements that semantically CANNOT be a button: a clickable `<TableRow>` (keeps table semantics; pair with `tabIndex={0}` + `onKeyDown`, exemplar `admin-audit-log-table.tsx`) and a `<Label>` wrapping a hidden radio/checkbox (exemplar `appearance-settings.tsx` theme cards).
- Explicit `cursor-default` is for one case: suppressing the text I-beam on non-selectable metadata (e.g., a `TooltipTrigger` span). NEVER pair it with `pointer-events-none`: an unhoverable element never renders its own cursor, so the class is dead code.
- Disabled buttons are excluded on purpose: shadcn applies `pointer-events-none` via the `disabled:` variant, and the arrow cursor is the correct affordance there.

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
