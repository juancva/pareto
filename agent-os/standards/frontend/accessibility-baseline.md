# Accessibility (a11y) Baseline

Make your app usable by everyone. For MVPs, implement the basics (keyboard nav, alt text, contrast) and scale with user growth.

## Forms (Most Common Failure)

```tsx
<div className="space-y-2">
  <Label htmlFor="email">Email</Label>
  <Input
    id="email"
    type="email"
    aria-invalid={!!errors.email}
    aria-describedby={errors.email ? 'email-error' : undefined}
  />
  {errors.email && (
    <p id="email-error" className="text-sm text-destructive" role="alert">
      {errors.email.message}
    </p>
  )}
</div>
```

- Every `<Input>` has a `<Label>` (visible or `sr-only`)
- Error messages linked with `aria-describedby`
- `aria-invalid` on fields with errors
- `role="alert"` on error messages
- `shouldFocusError: true` in React Hook Form

## Never Color Alone

```tsx
// ❌ Only color indicates status
<span className="text-green-500">Active</span>

// ✅ Color + icon + text
<span className="text-green-600 flex items-center gap-1">
  <CheckCircle className="h-4 w-4" /> Active
</span>
```

## Checklist (Every Feature)

```
Images:
  □ Every <img> has alt (descriptive or "" for decorative)
  □ Icon-only buttons have aria-label

Forms:
  □ Every input has a label (visible or sr-only)
  □ Errors linked with aria-describedby
  □ aria-invalid on error fields
  □ Focus moves to first error on submit

Color:
  □ Text contrast ≥ 4.5:1 (3:1 for large text)
  □ State not communicated by color alone

Keyboard:
  □ All interactive elements reachable via Tab
  □ Focus indicator visible (focus-visible ring)
  □ No focus traps (except inside modals)

Dynamic:
  □ aria-live on dynamic notifications
  □ aria-busy on loading states
```

## Rules

- **`aria-describedby` on `<Input>`, never on `<form>`** — screen readers associate the description with the focused element, not the form container. Use conditional: `aria-describedby={error ? "field-error" : undefined}`
- **Label every input** — visible or sr-only
- **4.5:1 contrast minimum** — check with DevTools color picker
- **Don't rely on color alone** — add icon or text for status
- **Keyboard accessible** — if it's clickable, it must work with keyboard
- **Focus visible** — don't remove focus rings from shadcn components
- **`<button>` for actions, `<a>` for navigation** — avoid `<div onClick>`
- **Target Lighthouse 90+** — document trade-offs if below 80
- See also: `interactive-states` for touch targets (44px) and element state styles
- See also: `modal-sheet-drawer-patterns` for Dialog/Sheet accessibility
- See also: `form-patterns` for form error display with ARIA
