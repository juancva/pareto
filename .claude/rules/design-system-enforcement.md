---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.css"
---

# Design System Enforcement

Trigger: writing or editing `.tsx`, `.jsx`, `.css`. Apply to NEW code in diff only; ignore untouched legacy. Surface as `[improvement: <severity>]` bundled at end of response. Non-blocking.

Sub-agent dispatch (mandatory): when dispatching builder/ui-builder agents that create UI, include this in the prompt: "All colors must use semantic tokens from `app/globals.css`. If a needed color has no token, create the CSS variable in `globals.css` (`:root` + `.dark` + `@theme inline`) FIRST, then use it. Never hardcode palette colors like `bg-amber-500`."

## Checks

### 1. No hardcoded colors (critical)

Flag hex (`#fff`), `rgb(`, `rgba(`, `hsl(`, or palette classes (`bg-blue-500`, `text-red-600`, `bg-amber-500`, etc.). Allowed: semantic tokens only (see `app/globals.css` `@theme inline` for the live list). Need a color with no token? Create the CSS variable first (both themes + `@theme inline`), then use it. No exceptions.
Standard: `frontend/tailwind-design-tokens`.

### 2. No arbitrary Tailwind values (should-fix)

Flag `p-[13px]`, `text-[17px]`, `rounded-[7px]`, `w-[437px]`. Allowed: scale values (`p-4`, `text-sm`, `rounded-md`). Exception: `max-w-[65ch]` for prose with `{/* ds-exception: reason */}`.

### 3. No inline styles (should-fix)

Flag `style={{ }}` in JSX. Exception: dynamic runtime values with `{/* ds-exception: dynamic value */}`.

### 4. No custom fonts outside system (should-fix)

Flag `font-family` declarations outside `tailwind.config.ts` or `globals.css`.

### 5. Custom component gate (should-fix)

New component without shadcn/platform base must show `/find-ui-components` search evidence (or document why skipped) plus user approval.

### 6. Spacing scale violations (should-fix)

Flag in new code: `space-y-2|3` as top-level rhythm on `app/` pages; new `app/(app)/` page repeating `mx-auto flex w-full ... gap-* px-* py-*` instead of `PageShell`; layout + child page both adding padding (double padding); reusable `components/` with `mt-*|mb-*|pt-*|pb-*` on root (margin-free violation: external spacing belongs to parent); reusable component with static spacer child for hint text (use two-div + `items-start` on parent flex; never `absolute top-full` for hints in tight gaps); inline `<nav>` with Previous/Next pagination instead of `CursorPagination`/`DataTablePagination`; `<table>` + pagination as siblings without `flex flex-col gap-4` wrapper; pagination `<nav>` with `pt-4|py-4`; data-table fragment without `flex min-w-0 flex-col gap-4` wrapper grouping toolbar+table; toolbar `pb-4` inside data table.
Standards: `frontend/spacing-scale`, `frontend/component-patterns`, `frontend/content-area-layout` (Sections 3b, 10).

### 7. Tab spacing override (should-fix)

Settings-style page `<Tabs>` whose content has forms/sections/cards but no `className="gap-6"` (defaults to `gap-2` = 8px, too tight). Skip DataTable toolbars, filter bars, chart toggles, compact contexts.

### 8. Card without CardHeader (should-fix)

`<Card>` containing only `<CardContent>` (no header) and no `py-0` on Card. Default `py-6` + CardContent padding = double padding. Fix: add `py-0` to Card. Skip Cards with both Header + Content.

### 9. Form and content area spacing (should-fix)

Flag: `<form>` with `gap-4` in full-page context (use `gap-6`; `gap-4` is dialog/sheet compact density for **single-section** forms only); `<form>` inside `Dialog|Sheet` with `<Separator />` between sections but parent still `gap-4` (use `gap-6` between sections, `gap-4` within each section group — see `change-password-dialog.tsx`); reusable component in `components/` self-wrapping in `<Card>` (parent decides); `space-y-*` on `<TabsContent>` (use `flex flex-col gap-*`); skeleton with different spacing classes than the component it mimics.
Standard: `frontend/spacing-scale` (Overlay/Modal Spacing), `frontend/modal-sheet-drawer-patterns` (Multi-section Form Dialog).

### 10. Table cell and row spacing (should-fix)

Flag: `TableCell` or `<td>` with custom `p-*|py-*` differing from base `px-3 py-2`; `<td>` lacking `h-13` in mixed-content tables (note: `min-height` on `<tr>` is a CSS no-op, enforce on `<td>`); inner `<div>` padding inside an already-padded `<td>` (double padding); multiline `<td>` (`whitespace-normal`, `break-words`, stacked lines) without `align-top`.
Standard: `frontend/content-area-layout` Section 10.

### 11. Sheet/Drawer content-fit (should-fix)

`<SheetContent side="right|left">` with fewer than 3 distinct sections or no scrollable container. Suggest bottom Drawer (content-fit) or enrich content. Skip: 5+ field forms, scrollable lists/tables, multi-expandable sections, sidebar-layout sheets (verify `w-full sm:max-w-lg`).

### 12. Overlay backdrop contrast (should-fix)

`SheetOverlay` or overlay wrapper with `bg-black/30` or lower for Sheet/Drawer. Use `bg-black/50` (no blur) for adequate separation. Skip Popover/Tooltip overlays (low opacity is correct there).
Standard: `frontend/modal-sheet-drawer-patterns` (Backdrop Intensity).

### 13. Sheet/Drawer description rows (should-fix)

`flex items-center` rows in `<SheetContent|DrawerContent>` or read-only detail panels where left column is fixed-width muted label (e.g., `w-20 shrink-0` + `text-muted-foreground`) and right column may wrap. Centered labels drift between lines. Fix: `items-start` on row, `pt-0.5` on label, `min-w-0 flex-1` on value (add `break-words|break-all` for tokens). Skip provably single-line both sides.
Standard: `frontend/content-area-layout` Section 6.

### 14. Overlay fade timing consistency (should-fix)

Any `*Overlay` in `components/ui/` (`Dialog|Sheet|Drawer|AlertDialog`) missing `duration-100`. All four overlays must share the same fade timing.
Standard: `frontend/modal-sheet-drawer-patterns` (Overlay Fade Timing).

### 15. Dialog optical center positioning (should-fix)

`DialogContent` or `AlertDialogContent` in `components/ui/` using `top-1/2`. Use `top-[45%]` for optical center (perceived vertical balance). Skip Sheet/Drawer (edge-anchored, not centered).
Standard: `frontend/modal-sheet-drawer-patterns` (Dialog Vertical Positioning).

### 16. Missing async states (should-fix)

Component using `useQuery|useSWR|useSuspenseQuery|fetch|axios` for data fetching with no loading/error/empty branch in JSX. Exclude fire-and-forget mutations (delete/update Server Actions that don't render fetched data).
Standard: `frontend/async-ui-states`.

### 17. AI slop wrappers (nit)

`<div>` whose only child is another `<div>` or single component, with no `className|handler|ref|role|id|data-*` or conditional. Exception: forwardRef refs, `data-*` attrs, `{condition && <div>...}`. Note: `/deslop` catches these at branch level; this is the write-time guard.

### 18. Duplicate shadcn primitive (should-fix)

New component in `components/` (NOT `components/ui/`) named `Button|Input|Select|Dialog|Sheet|Tabs|Card|Badge|Avatar|Tooltip` when `components/ui/` already exports it. Skip composition wrappers (e.g., `SubmitButton` wrapping `Button` with loading state).

### 19. Verbose className (nit)

Element in `app/` or `components/` (excluding `components/ui/`) with 15+ Tailwind classes. Suggest `cn()` composition or `cva()` variants.

### 20. Missing keyboard navigation (should-fix)

`onClick` on non-interactive HTML (`<div>|<span>|<li>|<section>|<article>`) without `role|tabIndex|onKeyDown|onKeyUp`. Use `<button>` instead, or add `role="button"` + `tabIndex={0}` + `onKeyDown`.
Standard: `frontend/accessibility-baseline`.

### 21. Sidebar-aware filter breakpoints (should-fix)

Filter toolbar in `app/(app)/`, `components/admin/`, `components/data-table/` using `sm:flex-row|flex-wrap|max-w-*|flex-1|w-*` for inline layout. Sidebar consumes ~340px, so `sm:` (640px viewport = ~300px content) is too narrow. Use `lg:` equivalents (`lg:flex-row`, `lg:max-w-sm`, etc.); content area is ~684px there.
Standard: `frontend/table-filter-patterns` (Sidebar-aware breakpoints).

### 22. Search input focus loss via early return (critical)

Component with: (a) early return on `!data` or `isLoading && !data` returning skeleton, AND (b) `<SearchInput>` rendered only in the main (non-skeleton) return path. On filter change with empty cache, `data` becomes undefined, toolbar unmounts, input loses focus mid-typing. Fix: `placeholderData: (prev) => prev` on the backing `useQuery` so `data` is never undefined after first load. Skip when search input is rendered outside the conditional block.
Standard: `frontend/data-table-interactivity` (Search Input Stability).

### 23. Unguarded defaultValue sync in controlled inputs (critical)

`useEffect([externalProp])` calling `setValue(externalProp)` without `if (document.activeElement !== inputRef.current)` guard. Pattern overwrites in-progress user input when external state changes (e.g., URL param clears mid-typing). Applies to any controlled `<Input>`/`<input>` syncing parent prop or URL value into local state.
Standard: `frontend/useEffect-discipline` (Syncing external state into a controlled input).

### 24. Flex children with truncatable text missing min-w-0 (should-fix)

Flex container (`flex|inline-flex`) with child using `truncate|line-clamp-*` where the container (or direct parent of the truncated text) lacks `min-w-0`. Without it, flex children default `min-width: auto` and refuse to shrink, causing column expansion instead of truncation. Different from Check 19 (style): this is layout integrity.
Standard: `frontend/modular-layout` (min-w-0 as Composition Principle).

### 25. Layout breakpoints skipping levels (should-fix)

`grid-cols-1 lg:grid-cols-3` without intermediate `md:grid-cols-2` (1 to 3 jump); `sm:grid-cols-3` for page-level layout (start at `md:` due to sidebar). Exception: `md:grid-cols-2 xl:grid-cols-4` (doubling, not jarring).
Standard: `frontend/modular-layout` (Breakpoint Reference).

### 26. Arbitrary max-width on layout containers (should-fix)

`max-w-[Npx|Nrem]` on layout containers (page wrappers, sections, card grids). Use scale values (`max-w-sm` through `max-w-7xl`, `max-w-prose`). Exception: `max-w-[65ch]` for prose with `{/* ds-exception: prose content */}`.
Standard: `frontend/modular-layout` (Constraint wrapper).

### 27. Toast position must be top-right (critical)

Any `<Toaster position="...">` in `app/layout.tsx` or any layout where position is NOT `"top-right"`. Bottom positions are blocked by mobile nav bars and cookie banners. This project uses Sonner (`components/ui/sonner.tsx`).
Standard: `frontend/toast-notification-system` (Position rule).

### 28. Absolute positioning inside overflow-hidden (nice-to-have)

Element with `absolute` whose parent chain (up to 3 levels) contains `overflow-hidden`, with no `{/* ds-exception: reason */}`. Element will be clipped.
Standard: `frontend/modular-layout` (Position Conventions).

### 29. Marketing layout vertical rhythm parity (should-fix)

Marketing/landing layout (`app/(marketing)/layout.tsx`, `app/page.tsx`, or any file importing both `Navbar*` and `Footer*` from `components/marketing/`) where `max(navbar.py, footer.py) / min(...) > 3`. Common offender: shadcnblocks footers ship `py-20` assuming `py-20` navbars; project navbars are usually `py-4|6` -> 1:5 ratios = dead space. Suggested mapping: navbar `py-4` -> footer `py-8` to `py-10`; `py-6` -> `py-10` to `py-12`; `py-20` -> `py-20` to `py-24`. Skip with `{/* ds-exception: rhythm intentional */}` or when no Footer present.
Standard: `frontend/marketing-layout-rhythm`.

### 30. Fieldset/legend inside flex/grid container (should-fix)

`<fieldset className="flex|grid">` containing `<legend>` child. `<legend>` does NOT participate in flex/grid `gap` (HTML4 legacy), causing missing spacing. Replace with `<div>` + `<Label>` and add `role="group"` + `aria-labelledby` for a11y.
Rule: `~/.claude/rules/fieldset-legend-flex-gap.md`.

### 31. External clear/reset button on combobox or select (should-fix)

`<Button>` labeled "Limpiar|Clear|Reset" as sibling of a combobox, select, or popover trigger (not inside it). Overflows containers on narrow viewports. Move clear inside trigger as X icon.
Standard: `frontend/inline-clear-pattern`.

### 32. Required field without programmatic/visual indicator (should-fix)

Form control whose Zod schema field is NOT `.optional()` (i.e. required) but the rendered input lacks `aria-required="true"` (or the HTML `required` attribute). The programmatic signal is MANDATORY on every required control, regardless of visual treatment, so screen readers announce "required" before submit (not only as a post-submit error). Separately, apply the visual MARK-THE-MINORITY rule: all-required/short forms (login, signup) get NO per-field asterisk; mixed forms mark the minority (asterisk the required ones via the `required` prop on `FormLabel`/`Label`, or label the optional ones "(optional)"). Derive required from the schema, never by hand. Skip: non-form inputs, search boxes, filters, read-only fields.
Standard: `frontend/form-patterns` (Required field indicators).

### 33. Suspense fallback shape mismatch (should-fix)

A `*Skeleton` component used as the fallback of a boundary that covers multiple structurally different states (a `[[...tab]]`/`[[...step]]` route segment, tabs, wizard steps, view modes) WITHOUT receiving the prop that selects the state: every state flashes one shape (usually the first tab's) and mismatched content lands. Also flag: a skeleton hardcoding item counts (tab triggers, columns, rows) that the real UI derives from a constant or prop (`ACCOUNT_TABS`, `columnCount`); and inline `animate-pulse` divs where the `Skeleton` primitive + shared fragment should be reused. Fix: one skeleton component whose body switches on the same prop that drives the real UI (exemplar: `account-page-skeleton.tsx`, `activeTab`). Skip when the covered states genuinely share chrome (same Card/header/table shape: a parameterized generic is correct).
Standard: `frontend/loading-skeleton-patterns`.

## Standards referenced

All under `agent-os/standards/frontend/`: `tailwind-design-tokens`, `platform-first-ui`, `typography-spacing-system`, `spacing-scale`, `content-area-layout`, `modal-sheet-drawer-patterns`, `ai-design-system-gotchas`, `accessibility-baseline`, `async-ui-states`, `table-filter-patterns`, `modular-layout`, `toast-notification-system`, `inline-clear-pattern`, `marketing-layout-rhythm`, `data-table-interactivity`, `useEffect-discipline`, `component-patterns`, `form-patterns`, `loading-skeleton-patterns`.

Routing + spacing decision tree (when to read vs edit-time): `agent-os/standards/frontend/spacing-scale.md` and the `frontend/*` index in `agent-os/standards/index.yml`.

## Related rules

- `~/.claude/rules/component-install-adaptation.md`: post-install checklist for shadcn/shadcnblocks blocks (vendor code deliberately skipped here).
- `~/.claude/rules/fieldset-legend-flex-gap.md`: deeper fix detail for Check 30.
