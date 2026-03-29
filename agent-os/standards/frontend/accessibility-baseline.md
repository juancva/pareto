# Accessibility (a11y) Baseline

Make your app usable by everyone. For MVPs, implement the basics (keyboard nav, alt text, contrast) and scale with user growth.

## Forms (Most Common Failure)

```tsx
<Field data-invalid={!!errors.email}>
  <FieldLabel htmlFor="email">Email</FieldLabel>
  <Input
    id="email"
    type="email"
    aria-invalid={!!errors.email}
    aria-describedby={errors.email ? "email-error" : undefined}
  />
  {errors.email && (
    <FieldDescription id="email-error" role="alert">
      {errors.email.message}
    </FieldDescription>
  )}
</Field>
```

- Use `Field` + `FieldLabel` (not raw `div` + `Label`). `data-invalid` on `Field`, `aria-invalid` on control.
- Every input has a `FieldLabel` (visible or `sr-only`)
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

## Data Tables

Interactive tables with sorting, filtering, and selection need specific a11y attributes beyond basic HTML `<table>`.

```tsx
// Sortable column header
<TableHead
  aria-sort={
    sorted === "asc" ? "ascending"
    : sorted === "desc" ? "descending"
    : column.getCanSort() ? "none"
    : undefined
  }
>

// Pagination nav wrapper
<nav aria-label="Pagination">

// Row selection checkbox
<Checkbox
  aria-label="Select row"
  // or for header: aria-label="Select all"
/>

// Rows-per-page select
<SelectTrigger aria-label="Rows per page">

// Page navigation buttons
<Button aria-label="Go to previous page" disabled={!canPrevious}>
<Button aria-label="Go to next page" disabled={!canNext}>
```

- `aria-sort` on every sortable `<th>`: `ascending`, `descending`, or `none` (omit for non-sortable columns)
- `aria-label` on pagination `<nav>`, page buttons, rows-per-page select, and selection checkboxes
- `<button>` for pagination controls (not `<a>` tags, which imply URL navigation)
- Selected rows: use `data-state="selected"` for visual styling (shadcn convention)
- Empty state: colspan full row with descriptive text (not just blank space)
- Loading state: render skeleton rows matching column count for layout stability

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

Data Tables:
  □ aria-sort on sortable column headers
  □ aria-label on pagination nav and controls
  □ <button> for pagination (not <a>)
  □ Selection checkboxes have aria-label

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
