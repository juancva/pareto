# Scrollbar and overflow patterns

Use three levels (**A / B / C**) for native scrollbars on nested scrollports. Match **chrome** vs **data** surfaces. The `no-scrollbar` utility ships with shadcn Tailwind (`scrollbar-width: none` + WebKit hidden); do not duplicate it in `globals.css` without a documented reason.

## Levels A, B, C

| Level | Behavior                                                                | Typical use                                             |
| ----- | ----------------------------------------------------------------------- | ------------------------------------------------------- |
| **A** | Always hide native bar (`no-scrollbar`) + keep `overflow-*`             | Tabs strip, sidebar nav scroll, Command list            |
| **B** | Bar hidden at rest; thumb/bar appears while scrolling or on hover/focus | Optional polish; needs JS or `ScrollArea`, not CSS-only |
| **C** | Native bar visible, or `scrollbar-width: thin` with tokens              | Table wrapper, `<pre>` / JSON blocks, dense data        |

**BAD:** Table or `<pre>` with **A** only and no **B** implementation, no overflow hint, and no visible bar (users miss horizontal content).

**BAD:** Relying on the OS (e.g. macOS “show when scrolling”) as the only signal for app-controlled `div` scrollports.

**GOOD:** Scrollable `TabsList` with `max-w-full justify-start overflow-x-auto no-scrollbar overflow-y-hidden` and triggers `flex-none`. Table header `TableRow` uses `suppressHover`. Data grids use **`TableWithOverflowHint`**: optional **Scroll** strip above the **bordered** scroll frame (not inside the border, no faux header rule).

## Surface matrix

- **Sidebar** inner nav: **A** (already in `components/ui/sidebar.tsx`).
- **TabsList** horizontal strip: **A** + `min-w-0 w-full` on `<Tabs>` when inside shell layouts.
- **Command** list: **A** (already in `components/ui/command.tsx`).
- **Select / DropdownMenu** viewport: **A** optional if you unify overlay chrome.
- **Table** (`components/ui/table.tsx` wrapper): default **C**; optional **`horizontalOverflowHint`** shows a one-line hint only when overflow is meaningful (`scrollWidth > clientWidth + 8px`; `useHorizontalOverflow`). Hint sits **above** the bordered scroll frame (see Horizontal overflow hint section). Prefer **`TableWithOverflowHint`** for admin grids (`DataTable`, audit log, roles matrix, matching skeleton); use plain **`Table`** (default no hint) for simple tables.
- **Document / `<main>`:** never **A** on page scroll.

## Transient (B)

There is no cross-browser CSS rule for “show scrollbar only while scrolling” on arbitrary elements. Implement **B** with:

- Small hook: toggle class on `scroll` / `pointerenter`, timeout ~300–500ms; or
- Radix **`ScrollArea`** (`components/ui/scroll-area.tsx`) with themed thumb.

Do not treat “it works on my Mac” as product policy.

## Horizontal overflow hint above tables (optional)

A one-line hint (**Scroll** between `ChevronsLeft` / `ChevronsRight`, `text-xs text-muted-foreground`, lucide `size-4`) **above** the table can help when the bar is hidden (**A**/**B**).

- **Must** show only when horizontal overflow is **meaningful** (implementation: `scrollWidth > clientWidth + 8px` to skip sub-pixel and barely-there scroll); re-check with `ResizeObserver` and after data changes.
- **Avoid** a static `md:hidden` hint without measurement (false positives on narrow viewports).
- With **C** (always-visible bar), a hint is usually **redundant** unless you document an exception (e.g. overlay bar hard to see).

Use tokens only: `text-muted-foreground text-xs`, `lucide-react` chevrons at `size-4`, `cn()` from `lib/utils`. Use `m-0 py-0.5 px-2 leading-none`, `flex gap-0.5`, `select-none whitespace-nowrap`; **no** full-width rule under the hint (it is auxiliary, not a header row). **Placement:** wrap hint + framed scrollport in one vertical stack (`gap-1`): hint **outside** the rounded border that wraps the scrollport (so the strip does not read as part of the grid). Not inside `<table>`. When the table already lives in a **Card**, pass **`overflowScrollFrameClassName=""`** on **`TableWithOverflowHint`** so you do not double-border.

**Header row hover:** shadcn `TableRow` defaults to `hover:bg-muted/50` for body stripes. Header rows built with `TableRow` inside `<TableHeader>` must pass **`suppressHover`** so column labels do not flash a row hover state. `DataTable` and audit log table do this for header groups.

**Read-only badges** in dense tables: add `pointer-events-none cursor-default` on `Badge` when the cell is not interactive, so hover/focus styles do not imply a control.

See `tailwind-design-tokens`, `component-patterns`, `admin-ui-patterns`.

## Design system

- Semantic tokens only (`text-muted-foreground`, not raw gray utilities).
- Icons: `lucide-react`, sizes aligned with tabs/sidebar.
- Do not paste legacy markup from other repos; reimplement to match this stack.

## Rules

- Classify each scrollport as **chrome**, **overlay**, or **data** before choosing A/B/C.
- Scrollable tab lists: `no-scrollbar` when using horizontal `overflow-x-auto` unless an exception is documented.
- Data tables: default **C**; **A** only with **B** or a measured hint.
- See also: `navigation-patterns` (tabs mobile), `responsive-design-patterns` (horizontal overflow), `accessibility-baseline`, `admin-ui-patterns`, `tailwind-design-tokens`, `component-patterns`.
