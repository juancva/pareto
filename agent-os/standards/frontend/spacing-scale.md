# Spacing Scale

Consistent spacing across the entire app using an 8px-grid base aligned with the Tailwind default scale.

## Scale

| px  | Tailwind | Name        | Use for                                                                      |
| --- | -------- | ----------- | ---------------------------------------------------------------------------- |
| 2   | 0.5      | hairline    | Borders, dividers                                                            |
| 4   | 1        | micro       | Icon-text inline gap                                                         |
| 8   | 2        | compact     | Label+input, button groups, list items                                       |
| 12  | 3        | snug        | Toolbar items, inline groups                                                 |
| 16  | 4        | base        | Card padding (compact), form field internal                                  |
| 24  | 6        | comfortable | Card padding (standard), form fields, tab-to-content, page header-to-content |
| 32  | 8        | spacious    | Between page sections with separators                                        |
| 48  | 12       | extra       | Hero sections, page breathing room (rare)                                    |

## Page Layout Tokens

| Context                                | Value                         | Notes                                                                                      |
| -------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------ |
| Page padding                           | `px-4 py-6 lg:px-6 lg:py-8`   | Responsive, applied by PageShell                                                           |
| Page header to content                 | `gap-6`                       | Between title/description and first content                                                |
| Section to section (with Separator)    | `space-y-8`                   | Major sections separated by `<Separator />`                                                |
| Section to section (without Separator) | `space-y-6`                   | Adjacent sections without visual divider                                                   |
| Tab bar to content                     | `gap-6`                       | Override Tabs default `gap-2`. See `content-area-layout.md` Section 2 for full tab anatomy |
| Form fields                            | `gap-6`                       | Between field groups                                                                       |
| Label + input + error                  | `gap-2`                       | Tight group within a field                                                                 |
| Card padding                           | `p-6` standard, `p-4` compact | Compact for nested or info-only cards                                                      |
| Toolbar items                          | `gap-3`                       | Search, filters, action buttons in a row                                                   |
| Table + pagination wrapper             | `flex flex-col gap-4`         | Groups table and pagination as a unit                                                      |

## PageShell Component

Use `PageShell` (`components/page-shell.tsx`) for any page with the title + description + separator pattern:

```tsx
<PageShell title="Users" description="Manage user accounts." maxWidth="5xl">
  {content}
</PageShell>
```

- `maxWidth="2xl"` for form/settings pages (Account)
- `maxWidth="5xl"` (default) for table/data pages (Users, Audit logs)
- Dashboard and other unique layouts do not use PageShell

## Toolbar Layout

Search + filters on the same row with responsive wrapping:

```tsx
<div className="flex flex-wrap items-center gap-3">
  <Input placeholder="Search..." className="max-w-sm" />
  <Select>...</Select>
  <Select>...</Select>
</div>
```

- Search first (primary action, most frequent use)
- Filters after search
- `flex-wrap gap-3` stacks naturally on narrow viewports
- Domain-specific filters are composed externally, not inside generic DataTable components

## Component Density

Three density tiers aligned with IBM Carbon and Radix Themes conventions. Default: `md` for standard pages, `sm` for data-dense admin tables and pagination controls.

| Component                   | Compact (sm)  | Default (md)  | Spacious (lg) |
| --------------------------- | ------------- | ------------- | ------------- |
| Table row height            | `h-10` (40px) | `h-12` (48px) | `h-14` (56px) |
| Table cell padding          | `px-3 py-2`   | `px-4 py-3`   | `px-4 py-4`   |
| Dropdown menu item          | `h-8` (32px)  | `h-9` (36px)  | `h-10` (40px) |
| Select trigger (in toolbar) | `h-8` (32px)  | `h-9` (36px)  | `h-10` (40px) |
| Sidebar nav item            | `h-8` (32px)  | `h-9` (36px)  | `h-10` (40px) |
| Pagination select           | `h-8`         | `h-9`         | `h-10`        |

Note: `min-h-11` (44px) on standalone touch-interactive controls ensures WCAG 2.5.8 touch target compliance. Pagination selects are exempt because the parent `<nav>` row already provides sufficient touch area.

## Overlay/Modal Spacing

| Context                                      | Value       | Notes                                                                 |
| -------------------------------------------- | ----------- | --------------------------------------------------------------------- |
| Dialog padding                             | `p-6`       | Standard dialog content (`DialogContent` grid also uses `gap-6`)      |
| Dialog header/footer                         | `px-6 py-4` | Tighter vertical for chrome areas                                     |
| Dialog form (single section, no `<Separator />`) | `gap-4` | Compact density for short forms (1 logical block)                     |
| Dialog form (multi-section with `<Separator />`) | `gap-6` | Between major blocks (e.g. verify identity → new value). Canonical: `change-password-dialog.tsx`; read-only context variant: `change-email-dialog.tsx` |
| Related fields within one dialog section     | `gap-4`     | Tight group (e.g. new password + confirm password in same `<div>`)    |
| Sheet padding                                | `p-6`       | Same as dialog                                                        |
| Drawer padding                               | `p-4`       | Tighter (mobile context)                                              |
| Popover padding                              | `p-4`       | Compact (contextual overlay)                                          |

## Inline Element Spacing

| Context             | Value           | Notes                      |
| ------------------- | --------------- | -------------------------- |
| Badge padding       | `px-2.5 py-0.5` | shadcn default             |
| Button icon gap     | `gap-2`         | Between icon and label     |
| Breadcrumb item gap | `gap-1.5`       | Between separator and text |
| Avatar + text group | `gap-3`         | Name/email next to avatar  |

## Toolbar Layout Patterns

Three patterns depending on filter count and action buttons:

```
Pattern A: Inline (2-4 filters) — default for most admin pages
┌─────────────────────────────────────────────────────────┐
│ [Search ──────────] [Filter A ▼] [Filter B ▼]          │
└─────────────────────────────────────────────────────────┘
flex flex-wrap items-center gap-3

Pattern B: Split (filters + bulk actions)
┌─────────────────────────────────────────────────────────┐
│ [Search ──────────] [Filter ▼]     [Export] [+ Add]    │
└─────────────────────────────────────────────────────────┘
flex flex-wrap items-center justify-between gap-3

Pattern C: Collapsed (5+ filters)
┌─────────────────────────────────────────────────────────┐
│ [Search ──────────] [⚙ Filters (3)]    [Export]        │
└─────────────────────────────────────────────────────────┘
Filters button opens Sheet/Popover with all filter controls
```

- **A**: 2-4 filter controls (most admin pages). Search first (primary action).
- **B**: Filters + bulk actions or CTA buttons. `justify-between` or `ml-auto` for right group.
- **C**: 5+ filter controls. Collapse into a Filters button that opens Sheet or Popover.

## Data Table Page Composition

Filters/toolbar + table + pagination MUST be wrapped in a single `flex min-w-0 flex-col gap-4` div. The component returns this wrapper as its root (or alongside portals like Sheet/AlertDialog in a fragment).

```tsx
// CORRECT — single wrapper, parent controls all gaps
<div className="flex min-w-0 flex-col gap-4">
  <div className="flex flex-wrap items-center gap-3">{/* filters */}</div>
  <TableWithOverflowHint>...</TableWithOverflowHint>
  <CursorPagination ... />  {/* or DataTablePagination */}
</div>

// WRONG — fragment with toolbar and table-wrapper as separate PageShell children
<>
  <div className="flex flex-wrap items-center gap-3 pb-4">{/* filters */}</div>
  <div className="flex flex-col gap-4">
    <TableWithOverflowHint>...</TableWithOverflowHint>
    <CursorPagination ... />
  </div>
</>
```

Rules:

- Filter bar div: NO `pb-4` or any bottom spacing on its root (margin-free)
- Table + pagination: inside the same wrapper, no sub-wrapper needed
- Overlays (Sheet, AlertDialog): outside the wrapper (they are portals)
- `DataTableToolbar`: NO `py-4` on its root (parent gap handles it)
- The wrapper is the single child of PageShell's content area
- The generic `DataTable` component already follows this pattern internally

## Card Without CardHeader (Banners, Toasts, Compact Cards)

When using `<Card>` with only `<CardContent>` (no `<CardHeader>`), the Card root `py-6` adds unwanted vertical padding on top of the content's own `p-*`. Fix: add `py-0` to the Card and let `CardContent` control all padding.

```tsx
// WRONG — double vertical padding (24px card + 16px content = 40px top)
<Card>
  <CardContent className="p-4">...</CardContent>
</Card>

// CORRECT — CardContent controls padding uniformly
<Card className="py-0">
  <CardContent className="p-4">...</CardContent>
</Card>
```

This applies to: cookie banners, notification toasts, inline alerts, and any compact card that skips `CardHeader`.

## Gap over space-y

Prefer `flex flex-col gap-*` over `space-y-*` for composition wrappers (containers that arrange siblings vertically).

| Use                   | For                                                                        |
| --------------------- | -------------------------------------------------------------------------- |
| `flex flex-col gap-*` | Composition wrappers, TabsContent, form roots, Stack patterns              |
| `space-y-*`           | Simple linear lists inside CardContent, field groups (acceptable shortcut) |

Why: `gap` works with wrapping, conditional children, and complex ordering. `space-y` adds negative margins that break with `flex-wrap`, `order-*`, or conditionally rendered children. See [Tailwind docs on Space Between](https://tailwindcss.com/docs/margin) and [Every Layout: The Stack](https://every-layout.dev/layouts/stack/).

For full content area rules (tabs, forms, cards, overlays, menus): see `content-area-layout.md`.

## Anti-Patterns

| Pattern                                                | Problem                                       | Fix                                                           |
| ------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------------------- |
| `p-4 lg:p-6` on layout AND `px-4 py-8` on page         | Double padding                                | Use PageShell (handles padding) or pick one layer             |
| `space-y-2` between major page sections                | Too tight, no breathing room                  | `space-y-6` minimum, `space-y-8` with separators              |
| Mixing `space-y-N` on parent with `mt-N` on children   | Conflicting spacing models                    | Pick one: either parent controls spacing or children do       |
| `p-[13px]`, `gap-[7px]`                                | Arbitrary values break the grid               | Use Tailwind scale values only                                |
| Tabs default `gap-2` for settings pages                | 8px is too tight for section content          | Override with `className="gap-6"`                             |
| Adding domain-specific filters to generic DataTable    | Breaks reusability                            | Compose toolbar externally, pass data via props               |
| `<Card>` with only `<CardContent>` (no `<CardHeader>`) | Double vertical padding from Card root `py-6` | Add `py-0` to Card, let CardContent `p-4` control all padding |
| `pt-4` or `py-4` on pagination `<nav>`                 | Component owns external spacing (fragile)     | Remove; parent wrapper uses `flex flex-col gap-4`             |
| Inline `<nav>` with Previous/Next in a page component  | Inconsistent pagination across pages          | Use `CursorPagination` or `DataTablePagination` component     |

## Margin-Free Components

**Reusable components never set their own external spacing.** No `mt-*`, `mb-*`, `pt-*`, or `pb-*` on a component's root element. The parent controls the gap between its children via `gap-*` or `space-y-*`.

This is the same principle shadcn/ui follows: none of its components have margin on their root.

```tsx
// BAD — component owns its external spacing; breaks when reused in a different context
export function PaginationNav() {
  return <nav className="pt-4 ...">...</nav>; // pt-4 is external spacing
}

// GOOD — margin-free component; parent controls the gap
export function PaginationNav() {
  return <nav className="...">...</nav>; // no top/bottom spacing
}

// GOOD — parent composition wrapper controls spacing between siblings
<div className="flex flex-col gap-4">
  <div className="rounded-md border">
    <Table />
  </div>
  <PaginationNav />
</div>;
```

This applies to ALL reusable components: pagination, cards, forms, banners, toolbars, modals — anything that could be placed in multiple contexts. The wrapper (`flex flex-col gap-*`) is the correct tool for spacing between siblings.

The term for the grouping div is **composition wrapper** or **Stack** (in some design systems).

## Rules

- **8px grid base**: all spacing values should be multiples of 4px (Tailwind 0.5, 1, 2, 3, 4, 5, 6, 8, 10, 12)
- **Tailwind scale only**: no arbitrary spacing values (`[Npx]`) unless documented with `{/* ds-exception: reason */}`
- **One padding layer**: layout OR page component controls outer padding, never both
- **PageShell for standard pages**: any page with title + description + separator should use PageShell
- **Consistent within a page**: all sections on the same page use the same spacing rhythm
- See also: `typography-spacing-system` for font sizes, weights, and text-specific spacing
- See also: `tailwind-design-tokens` for color tokens and theming
- See also: `responsive-design-patterns` for breakpoint strategy
