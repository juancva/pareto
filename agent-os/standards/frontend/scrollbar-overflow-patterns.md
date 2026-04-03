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

**GOOD:** Scrollable `TabsList` with `max-w-full justify-start overflow-x-auto no-scrollbar overflow-y-hidden` and triggers `flex-none`.

## Surface matrix

- **Sidebar** inner nav: **A** (already in `components/ui/sidebar.tsx`).
- **TabsList** horizontal strip: **A** + `min-w-0 w-full` on `<Tabs>` when inside shell layouts.
- **Command** list: **A** (already in `components/ui/command.tsx`).
- **Select / DropdownMenu** viewport: **A** optional if you unify overlay chrome.
- **Table** (`components/ui/table.tsx` wrapper): default **C**; **B** only with an explicit pattern (hook or `ScrollArea`).
- **Document / `<main>`:** never **A** on page scroll.

## Transient (B)

There is no cross-browser CSS rule for “show scrollbar only while scrolling” on arbitrary elements. Implement **B** with:

- Small hook: toggle class on `scroll` / `pointerenter`, timeout ~300–500ms; or
- Radix **`ScrollArea`** (`components/ui/scroll-area.tsx`) with themed thumb.

Do not treat “it works on my Mac” as product policy.

## Horizontal overflow hint above tables (optional)

A text row (“scroll” / “More columns”) **above** the table can help when the bar is hidden (**A**/**B**).

- **Must** show only when `scrollWidth > clientWidth`; re-check with `ResizeObserver` and after data changes.
- **Avoid** a static `md:hidden` hint without measurement (false positives on narrow viewports).
- With **C** (always-visible bar), a hint is usually **redundant** unless you document an exception (e.g. overlay bar hard to see).

Prefer tokens: `text-muted-foreground text-xs`, `lucide-react` icons at `size-4`, `cn()` from `lib/utils`. See `tailwind-design-tokens`, `component-patterns`.

## Design system

- Semantic tokens only (`text-muted-foreground`, not raw gray utilities).
- Icons: `lucide-react`, sizes aligned with tabs/sidebar.
- Do not paste legacy markup from other repos; reimplement to match this stack.

## Rules

- Classify each scrollport as **chrome**, **overlay**, or **data** before choosing A/B/C.
- Scrollable tab lists: `no-scrollbar` when using horizontal `overflow-x-auto` unless an exception is documented.
- Data tables: default **C**; **A** only with **B** or a measured hint.
- See also: `navigation-patterns` (tabs mobile), `responsive-design-patterns` (horizontal overflow), `accessibility-baseline`, `admin-ui-patterns`, `tailwind-design-tokens`, `component-patterns`.
