---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.css"
---

# Design System Enforcement

When writing or editing `.tsx`, `.jsx`, `.css`, or `.module.css` files, enforce design system compliance on NEW code in the diff.

## Trigger

You just created (Write) or modified (Edit) a file matching `**/*.tsx`, `**/*.jsx`, `**/*.css`.

## Checks (apply to new/changed code only — don't flag existing untouched code)

### 1. No hardcoded colors

Flag any of these in new code:

- Hex values: `#fff`, `#1a1a2e`, `#000000`
- RGB/HSL: `rgb(`, `rgba(`, `hsl(`
- Tailwind palette colors: `bg-blue-500`, `text-red-600`, `border-gray-300`, `bg-amber-500`, `bg-emerald-600`, `text-emerald-700`

**Allowed:** Semantic tokens only: `bg-background`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `bg-destructive`, `bg-success`, `bg-warning`, `border-border`, `bg-accent`, `text-primary-foreground`, etc.

**If you need a color with no existing token (e.g., success green, warning amber):** STOP. Do NOT hardcode and add a comment. Instead: (1) create the CSS variable in `globals.css` for both `:root` and `.dark`, (2) register it in the `@theme inline` block, (3) then use the new token. The token creation is part of the implementation, not a follow-up. No exceptions.

### Sub-agent instruction (MANDATORY)

When dispatching builder or ui-builder agents that create UI components, include this in the prompt: "All colors must use semantic tokens from globals.css. If you need a color that has no token, create the CSS variable in globals.css first (both :root and .dark themes, plus @theme inline registration), then use it. Never hardcode Tailwind palette colors like bg-amber-500 or text-emerald-600."

### Available semantic tokens

Check `app/globals.css` @theme inline block for the current list. As of 2026-03-28:

- `background`, `foreground`, `card`, `card-foreground`
- `primary`, `primary-foreground`, `secondary`, `secondary-foreground`
- `muted`, `muted-foreground`, `accent`, `accent-foreground`
- `destructive`, `destructive-foreground` (errors, danger)
- `success`, `success-foreground` (positive states, met requirements)
- `warning`, `warning-foreground` (caution states, medium strength)
- `border`, `input`, `ring`

### 2. No arbitrary Tailwind values

Flag any of these in new code:

- Arbitrary spacing: `p-[13px]`, `m-[22px]`, `gap-[7px]`
- Arbitrary font sizes: `text-[17px]`, `text-[0.9rem]`
- Arbitrary border radius: `rounded-[7px]`
- Arbitrary widths/heights that bypass the scale: `w-[437px]`

**Allowed:** Tailwind scale values only — `p-4`, `gap-6`, `text-sm`, `rounded-md`, etc.

**Exception:** Layout-specific values where no scale value fits (e.g., `max-w-[65ch]` for prose). Must be documented with `{/* ds-exception: reason */}`.

### 3. No inline styles

Flag `style={{ }}` in JSX.

**Exception:** Dynamic values computed at runtime (e.g., `style={{ width: `${percentage}%` }}`). Must include `{/* ds-exception: dynamic value */}`.

### 4. No custom fonts outside system config

Flag `font-family` declarations outside `tailwind.config.ts` or `globals.css`.

### 5. Custom component gate

When creating a new component that doesn't use any shadcn/ui or platform component as its base:

- Must show evidence of `/find-ui-components` search (or document why it was skipped)
- Must have user approval before implementation
- Surface as `[improvement: should-fix]` if no search evidence found

### 6. Spacing scale violations

Flag in new code:

- Page wrapper with `space-y-2` or `space-y-3` as the top-level vertical rhythm on an `app/` page file (not inside a card or list — those are fine with tight spacing)
- A new page in `app/(app)/` that repeats the `mx-auto flex w-full ... flex-col gap-* px-* py-*` + h1 + description + Separator pattern without using `PageShell` (`components/page-shell.tsx`)
- A new `app/(app)/layout.tsx` or `SidebarInset > main` wrapper that adds `p-*` or `px-*/py-*` alongside a child page that also adds its own padding (double padding — check if the child page uses `PageShell` which already handles padding)

**Allowed:** `space-y-4`+ for page sections. `PageShell` already handles outer padding for standard pages.

Additionally flag:

- An inline `<nav>` with Previous/Next pagination buttons rendered directly in a page or table component instead of using `CursorPagination` or `DataTablePagination`
- **Margin-free components violation:** any reusable component exported from `components/` with `mt-*`, `mb-*`, `pt-*`, or `pb-*` on its root element (external spacing belongs to the parent composition wrapper, not the component itself). Standard: `frontend/component-patterns` (Margin-Free Components).
- **Height-inflating spacer child:** a reusable component in `components/` that contains a static spacer element (`min-h-*`, `h-*`, or an empty `<div>` with fixed height) used to reserve space for hint/error/helper text. This inflates the component's effective height in parent flex rows, breaking alignment with sibling controls (`h-9` inputs, `h-9` select triggers). Fix: use a two-div structure: outer wrapper (sizing, no `relative`) contains an inner `relative` div (for icon positioning) plus the hint/helper `<p>` in normal document flow. The parent flex container must use `items-start` (not `items-center`) so sibling controls stay top-aligned when the hint makes the wrapper grow. Do NOT use `absolute top-full` for hints in tight-gap layouts (the text overlaps content below when the gap equals the text line-height). Standard: `frontend/content-area-layout` (Section 3b).
- A table (`rounded-md border`) and pagination component rendered as siblings without a `flex flex-col gap-4` wrapper grouping them
- A pagination `<nav>` with `pt-4` or `py-4` on it (anti-pattern: `pt-4` was the old approach before the margin-free pattern was adopted)
- **Data table page composition violation:** a data table component that returns a fragment with filter bar and table+pagination wrapper as separate siblings (they must be wrapped in a single `flex min-w-0 flex-col gap-4` div). Standard: `frontend/spacing-scale` (Data Table Page Composition).
- A filter bar or toolbar div with `pb-4` inside a data table component (the parent `gap-4` wrapper handles spacing between toolbar and table)

Note: Arbitrary spacing values (`p-[13px]`) are already caught by Check 2.

### 7. Tab spacing override (settings-style pages only)

Flag ONLY when ALL three are true in the same file:

1. A `<Tabs>` component is used as the primary navigation for a full-page settings/account surface (tabs whose content contains `<form>`, `<section>`, or full Card blocks — not filter tabs, data tabs, or inline tab bars)
2. The `<Tabs>` component does NOT have a `className` override for `gap`
3. The tab content renders full sections (forms, cards) not inline content (charts, short lists)

Fix: add `className="gap-6"` to `<Tabs>`. This overrides the default `gap-2` (8px) which is too tight for section-level content.

**Do NOT flag** `<Tabs>` in DataTable toolbars, filter bars, chart toggles, or any context where content density is compact.

### 8. Card without CardHeader (compact cards, banners)

Flag when a `<Card>` contains only `<CardContent>` (no `<CardHeader>`) AND the Card does NOT have `py-0` in its className.

The Card root has `py-6` by default. Without `CardHeader`, this creates double vertical padding (Card `py-6` + CardContent `p-*`). Fix: add `py-0` to the Card and let `CardContent` control all padding.

**Do NOT flag** Cards that have both `<CardHeader>` and `<CardContent>` (the default `py-6` + `gap-6` is correct for full cards).

## Enforcement behavior

- **New code in diff:** Flag violations as `[improvement: should-fix]` with the fix
- **Existing untouched code:** Don't flag (prevents noise on legacy code)
- **Non-blocking:** Never stop development. Surface at end of response, bundled.

### 9. Form and content area spacing

Flag in new code:

- A `<form>` root element with `gap-4` in a full-page context (should be `gap-6`; `gap-4` is only correct inside dialogs/sheets)
- A reusable component in `components/` that self-wraps in `<Card>` without being a semantically complete unit (parent should decide Card wrapping)
- `space-y-*` on a `<TabsContent>` when `flex flex-col gap-*` should be used (gap is preferred for composition wrappers)
- A skeleton layout that uses different spacing classes than the component it mimics

### 10. Table cell and row spacing

Flag in new code:

- A `TableCell` or `<td>` with custom `p-*` or `py-*` that differs from the base `px-3 py-2` (breaks row rhythm across the table)
- A `TableCell` or `<td>` without `h-13` when the table contains mixed-content rows (avatar+text rows alongside plain-text rows). Note: `min-height` on `<tr>` is a CSS no-op in table layout; enforce height on `<td>` instead.
- Padding applied on an inner `<div>` inside a cell when the `<td>` already has `p-*` (double padding)
- A `TableCell` (or `<td>`) that allows **wrapped / multiline** body text (`whitespace-normal`, long prose, `break-words`, stacked lines) without **`align-top`**. Default `align-middle` is for single-line dense rows; wrapped cells should top-align so labels and peer cells stay scannable.

Standard: `frontend/content-area-layout` Section 10.

### 11. Sheet/Drawer content-fit

Flag `<SheetContent side="right">` or `<SheetContent side="left">` when the children contain fewer than 3 distinct content sections (e.g., a form, a scrollable list, a detail grid) or no scrollable container. Sparse content in a full-height side sheet wastes viewport space.

Surface as `[improvement: should-fix]`: "This right/left Sheet has sparse content. Consider a bottom Drawer (content-fit height) or enriching the Sheet content to justify full viewport height."

**Do NOT flag** when:

- The Sheet contains a form with 5+ fields, a scrollable list/table, or multiple expandable sections
- The Sheet is inside a sidebar-based layout (admin, portal, dashboard); right sheet is the default overlay in sidebar layouts to preserve page context. Verify `w-full sm:max-w-lg` for full-screen mobile.

### 12. Overlay backdrop contrast

Flag `SheetOverlay` or any overlay wrapper with `bg-black/30` or lower when used for Sheet or Drawer overlays. These opacities are too low for adequate content separation.

Surface as `[improvement: should-fix]`: "Backdrop too subtle for sheet/drawer overlay. Use `bg-black/50` (no blur) for adequate content separation. See standard: `frontend/modal-sheet-drawer-patterns` Backdrop Intensity section."

**Do NOT flag** Popover or Tooltip overlays (low opacity is correct for those).

### 13. Sheet/Drawer description rows (label + value)

Flag in new code inside `<SheetContent>`, `<DrawerContent>`, or similar read-only detail panels:

- A horizontal row using **`flex items-center`** (or equivalent vertical centering) where the left column is a **fixed-width muted label** (e.g., `w-20 shrink-0` + `text-muted-foreground`) and the right column may **wrap** to multiple lines (timestamps, email, IDs, notes, JSON). Centered labels drift between lines and hurt scanning.

**Fix:** `items-start` on the row, `pt-0.5` on the label, `min-w-0 flex-1` on the value (add `break-words` / `break-all` for long tokens as needed).

**Do NOT flag** when both sides are provably single-line (e.g., only a Badge, or one short text node with no wrap).

Standard: `frontend/content-area-layout` (Section 6, Description rows).

### 14. Overlay fade timing consistency

Flag any `*Overlay` component (`DialogOverlay`, `SheetOverlay`, `DrawerOverlay`, `AlertDialogOverlay`) in `components/ui/` whose className is missing `duration-100`.

Surface as `[improvement: should-fix]`: "Overlay missing `duration-100`. All four overlay backdrops must include `duration-100` for consistent fade animation. See standard: `frontend/modal-sheet-drawer-patterns` Overlay Fade Timing section."

### 15. Dialog optical center positioning

Flag `DialogContent` or `AlertDialogContent` in `components/ui/` using `top-1/2` instead of `top-[45%]`.

Surface as `[improvement: should-fix]`: "Dialog uses geometric center (`top-1/2`). Use `top-[45%]` for optical center positioning (perceived vertical balance). See standard: `frontend/modal-sheet-drawer-patterns` Dialog Vertical Positioning section."

**Do NOT flag** Sheet or Drawer content (they are anchored to edges, not centered).

### 16. Missing async states

Flag a component that calls `useQuery`, `useSWR`, `useSuspenseQuery`, or `fetch`/`axios` for data fetching but renders no loading, error, or empty branch in the JSX.

**Exclude:** Fire-and-forget mutations (`useMutation`, `useAction`, Server Actions for delete/update) that do not render fetched data.

Surface as `[improvement: should-fix]`: "Component fetches data but has no loading/error/empty state. See standard: `frontend/async-ui-states`."

### 17. AI slop wrappers

Flag a `<div>` whose only child is another `<div>` or a single component, and the outer `<div>` adds no `className`, event handler, `ref`, `role`, `id`, or semantic attribute.

**Exception:** `<div>` with `ref` (forwardRef patterns), `data-*` attributes, or conditional rendering wrappers (`{condition && <div>...`).

Note: `/deslop` also removes these at branch level; this check catches them earlier at write-time.

Surface as `[improvement: nit]`: "Unnecessary wrapper div. Remove or add a className/semantic attribute."

### 18. Duplicate shadcn primitive

Flag a new component in `components/` (not `components/ui/`) named `Button`, `Input`, `Select`, `Dialog`, `Sheet`, `Tabs`, `Card`, `Badge`, `Avatar`, or `Tooltip` when `components/ui/` already exports that primitive.

**Do NOT flag** components that compose the primitive with added behavior (e.g., `SubmitButton` wrapping `Button` with loading state).

Surface as `[improvement: should-fix]`: "Component duplicates shadcn primitive `{name}` from `components/ui/`. Use the primitive directly or extend via `cn()`/`cva()`."

### 19. Verbose className

Flag a single element in `app/` or `components/` (excluding `components/ui/`) with 15+ Tailwind classes in its `className` string.

Surface as `[improvement: nit]`: "Element has {N} Tailwind classes. Consider extracting with `cn()` composition or `cva()` variants for readability."

### 20. Missing keyboard navigation

Flag `onClick` on a non-interactive HTML element (`<div>`, `<span>`, `<li>`, `<section>`, `<article>`) without any of: `role`, `tabIndex`, `onKeyDown`, `onKeyUp`.

Surface as `[improvement: should-fix]`: "Click handler on non-interactive element without keyboard support. Add `role=\"button\"`, `tabIndex={0}`, and `onKeyDown` handler, or use `<button>`. See standard: `frontend/accessibility-baseline`."

### 21. Sidebar-aware filter breakpoints

Flag a data table filter toolbar (parent of `SearchInput` + `Select`/`Popover` controls) that uses `sm:flex-row` or `sm:flex-wrap` for its inline layout breakpoint in a project with sidebar navigation.

In sidebar layouts, `sm:` (640px viewport) maps to only ~300px of content area (640 - 340px sidebar), which is too narrow for inline filters. The correct breakpoint is `lg:` (1024px viewport = ~684px content area).

Flag when ANY of these are true in sidebar layout context (`app/(app)/`, `components/admin/`, `components/data-table/`):

1. A filter container div uses `sm:flex-row` or `sm:flex-wrap`
2. A `SearchInput` or its wrapper uses `sm:max-w-*` or `sm:flex-1`
3. A `SelectTrigger` or date picker uses `sm:w-*` for fixed width

Fix: change all `sm:` responsive classes to `lg:` equivalents (`sm:flex-row` to `lg:flex-row`, `sm:max-w-sm` to `lg:max-w-sm`, `sm:w-44` to `lg:w-44`, etc.).

Surface as `[improvement: should-fix]`: "Filter toolbar uses `sm:` breakpoint for inline layout, but sidebar consumes ~340px. Use `lg:` so filters only go inline when content area is wide enough (~684px). See standard: `frontend/table-filter-patterns` (Sidebar-aware breakpoints)."

### 22. Search input focus loss via early return

Flag when a component has BOTH of these in the same file:

1. An early return based on `!data` or `isLoading && !data` that returns a skeleton/spinner
2. A `<SearchInput>` or filter input that only renders in the main return path (not inside the skeleton)

Surface as `[improvement: critical]`: "Search input only renders in the non-skeleton return path. If `data` becomes `undefined` during a filter change (new query key with no cache), the toolbar unmounts and the input loses focus. Add `placeholderData: (prev) => prev` to the backing `useQuery` hook so `data` is never `undefined` after first load. See standard: `frontend/data-table-interactivity` (Search Input Stability)."

**Do NOT flag** when the search input is rendered outside the conditional block (e.g., always rendered above the table, not gated by the same condition).

### 23. Unguarded defaultValue sync in controlled inputs

Flag a `useEffect` that calls `setValue(externalProp)` (syncing a parent prop or URL value into local state) when that effect has NO focus guard (`document.activeElement !== inputRef.current`).

This pattern clears active user input when external state changes while the user is typing. Example: `droppedBelowThreshold` clears the URL search param, which triggers `defaultValue` to change, which fires the unguarded `useEffect`, which overwrites the user's in-progress text with `""`.

```tsx
// BAD — flags this pattern
useEffect(() => {
  setValue(defaultValue); // no focus check
}, [defaultValue]);

// GOOD — correct pattern
useEffect(() => {
  if (document.activeElement !== inputRef.current) {
    setValue(defaultValue);
  }
}, [defaultValue]);
```

Surface as `[improvement: critical]`: "useEffect syncs external value into a controlled input without a focus guard. If external state changes while the user is typing, their input will be overwritten. Add `if (document.activeElement !== inputRef.current)` guard. See standard: `frontend/useEffect-discipline` (Syncing external state into a controlled input)."

**Applies to:** any `useEffect([externalProp])` that calls a `setState` setter with the prop value, inside a component that renders an `<input>` or `<Input>`.

### 24. Flex children with truncatable text missing min-w-0

Flag when ALL are true in new code:

1. A flex container (`flex` or `inline-flex` in className)
2. Contains a child with `truncate` or `line-clamp-*`
3. The flex container (or the direct parent of the truncated text) does NOT have `min-w-0`

Without `min-w-0`, flex children default to `min-width: auto` and refuse to shrink, causing column expansion instead of text truncation.

```tsx
// BAD
<div className="flex items-center gap-3">
  <span className="truncate">{name}</span>
</div>

// GOOD
<div className="flex min-w-0 items-center gap-3">
  <span className="truncate">{name}</span>
</div>
```

Surface as `[improvement: should-fix]`: "Flex container has truncatable text child but lacks `min-w-0`. Text will expand the column instead of truncating. See standard: `frontend/modular-layout` (min-w-0 as Composition Principle)."

Different from Check 19 (verbose className): this is about layout integrity, not code style.

### 25. Layout breakpoints skipping levels

Flag when new code uses a grid or layout breakpoint that skips a level:

- `grid-cols-1 lg:grid-cols-3` without `md:grid-cols-2` (jumps from 1 to 3 columns)
- `sm:grid-cols-3` for page-level layout (should start at `md:` due to sidebar)

Exception: `xl:grid-cols-4` jumping from `md:grid-cols-2` is acceptable (2 to 4 is a doubling, not a jarring jump).

Surface as `[improvement: should-fix]`: "Grid layout jumps from {N} to {M} columns without an intermediate breakpoint. Add `{missing_breakpoint}:grid-cols-{intermediate}` for smoother responsive behavior. See standard: `frontend/modular-layout` (Breakpoint Reference)."

### 26. Arbitrary max-width on layout containers

Flag `max-w-[Npx]` or `max-w-[Nrem]` on layout containers (divs wrapping page content, sections, or card grids). Scale values (`max-w-sm` through `max-w-7xl`, `max-w-prose`) are correct.

Exception: `max-w-[65ch]` for prose content is acceptable when documented with `{/* ds-exception: prose content */}`.

Surface as `[improvement: should-fix]`: "Arbitrary `max-w-[{value}]` on layout container. Use a Tailwind scale value (`max-w-sm` to `max-w-7xl`) or PageShell variant. See standard: `frontend/modular-layout` (Constraint wrapper)."

### 28. Toast position not top-right

Flag any `<Toaster ... position="...">` in `app/layout.tsx` or any layout file where `position` is NOT `"top-right"`.

Blueprint uses Sonner (`components/ui/sonner.tsx`). The required position is always `top-right`. Bottom positions are blocked by mobile nav bars and cookie banners.

```tsx
// BAD
<Toaster position="bottom-right" richColors closeButton />

// GOOD
<Toaster position="top-right" richColors closeButton />
```

Surface as `[improvement: critical]`: "Toast position is `{value}`. Must be `top-right`. Bottom positions are blocked by mobile nav bars and cookie banners. See standard: `frontend/toast-notification-system` (Position rule)."

### 27. Absolute positioning inside overflow-hidden

Flag when `absolute` appears in className of an element whose parent chain (up to 3 levels) contains `overflow-hidden`, and no `{/* ds-exception: reason */}` comment is present.

Surface as `[improvement: nice-to-have]`: "Element with `absolute` positioning is inside an `overflow-hidden` container. The element will be clipped. If intentional, add `{/* ds-exception: reason */}`. See standard: `frontend/modular-layout` (Position Conventions)."

### 29. Marketing layout vertical rhythm parity

Flag when a marketing/landing layout (`app/(marketing)/layout.tsx`, `app/page.tsx`, or any file importing both a Navbar* and Footer* from `components/marketing/`) renders Navbar and Footer whose root `py-*` produce a ratio greater than **1:3**.

Common offender: shadcnblocks footers ship with `py-20` (80px) assuming a navbar also `py-20`. Project navbars are usually compact (`py-4` to `py-6`), producing 1:5 ratios that look like dead space below the footer.

Detection: when editing the layout file, open the imported Navbar and Footer component files and extract the root `py-N` value. If `max(navbar, footer) / min(navbar, footer) > 3`, flag.

Surface as `[improvement: should-fix]`: "Marketing layout rhythm asymmetry: Navbar `py-{N}` vs Footer `py-{M}` = ratio 1:{R}. Target 1:1 to 1:3. Reduce footer or increase navbar. See standard: `frontend/marketing-layout-rhythm`."

Suggested mapping: navbar `py-4` → footer `py-8`-`py-10`; navbar `py-6` → footer `py-10`-`py-12`; navbar `py-20` → footer `py-20`-`py-24`.

**Do NOT flag** when: layout has no Footer, padding uses CSS variables, or `{/* ds-exception: rhythm intentional */}` is present.

### 28. Fieldset/legend inside flex/grid container

Flag when `<fieldset className="flex` or `<fieldset className="grid` contains a `<legend>` child. The `<legend>` element does NOT participate in CSS flexbox/grid gap (browser legacy from HTML4). This causes missing spacing between the legend and sibling elements.

Surface as `[improvement: should-fix]`: "`<legend>` inside flex/grid fieldset will ignore `gap`. Replace with `<div>` + `<Label>` and add `role=\"group\"` + `aria-labelledby` for a11y. See rule: `~/.claude/rules/fieldset-legend-flex-gap.md`."

### 29. External clear/reset button on combobox or select

Flag when a `<Button>` with text like "Limpiar", "Clear", "Reset" or similar is a sibling of a combobox, select, or popover trigger (not inside it). External clear buttons overflow containers on narrow viewports.

Surface as `[improvement: should-fix]`: "Clear action should be inside the trigger (X icon), not an external sibling. See standard: `frontend/inline-clear-pattern`."

## Standards referenced

This rule enforces these standards (consult for full details):

- `agent-os/standards/frontend/tailwind-design-tokens.md`
- `agent-os/standards/frontend/platform-first-ui.md`
- `agent-os/standards/frontend/typography-spacing-system.md`
- `agent-os/standards/frontend/spacing-scale.md`
- `agent-os/standards/frontend/content-area-layout.md`
- `agent-os/standards/frontend/modal-sheet-drawer-patterns.md`
- `agent-os/standards/frontend/ai-design-system-gotchas.md`
- `agent-os/standards/frontend/accessibility-baseline.md`
- `agent-os/standards/frontend/async-ui-states.md`
- `agent-os/standards/frontend/table-filter-patterns.md`
- `agent-os/standards/frontend/modular-layout.md`
- `agent-os/standards/frontend/toast-notification-system.md`
- `agent-os/standards/frontend/inline-clear-pattern.md`

## Related rules

- `~/.claude/rules/component-install-adaptation.md`: post-install checklist for shadcn/shadcnblocks blocks (lint, tokens, Card wrapping, sibling consistency). Complements this rule — covers vendor code that design-system-enforcement deliberately skips as "untouched".
