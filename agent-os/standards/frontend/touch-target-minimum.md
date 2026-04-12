# Touch Target Minimum

All interactive elements must meet WCAG 2.5.8 minimum target size of 44x44 CSS pixels.

## Applies To

- Icon-only buttons (e.g., "Show password" toggle, close buttons)
- Inline action buttons in tables (row action menus, edit/delete icons)
- Close buttons on modals, sheets, and drawers
- Toggle switches and checkboxes
- Small navigation links and icon links

## Implementation

Use Tailwind's `size-11` (44px) or `min-h-11 min-w-11` to ensure the clickable area meets the minimum. The visual icon can be smaller; the clickable area is what matters.

```tsx
// Correct: 44px touch target with smaller visual icon
<Button variant="ghost" size="icon" className="size-11">
  <EyeIcon className="size-4" />
</Button>

// Wrong: relies on default size which may be smaller than 44px
<Button variant="ghost" size="icon">
  <EyeIcon className="size-4" />
</Button>
```

## Common Violations

**Password visibility toggle:** Buttons using `absolute` positioning inside input fields often lack sufficient padding. Ensure the clickable area (including padding) meets 44x44px even when absolutely positioned.

**Table row actions:** DropdownMenuTrigger buttons in table cells are frequently undersized. Use `size-11` on the trigger button.

**Sheet/Dialog close buttons:** The default close button may be too small. Override with `min-h-11 min-w-11` if needed.

## Verification

Lighthouse audits this as the `target-size` finding. Run Lighthouse accessibility audit to catch violations. This standard prevents the finding from recurring across pages.

## Exception

Dense data tables where 44px targets would break the layout may use 32px minimum (`size-8`) if the same action is also available via right-click context menu or keyboard shortcut. Document the exception in a code comment.
