# Content Area Layout

Spacing and composition rules for every content container in the app: tabs, forms, cards, overlays, feedback, menus, and loading states. Covers the "what goes inside" question that other standards (spacing-scale, component-patterns) don't address.

## 1. Composition Principles

- **Parent owns spacing.** Children are margin-free (see `component-patterns.md` Margin-Free section). The composition wrapper (`flex flex-col gap-*`) controls vertical rhythm between siblings.
- **Parent decides Card wrapping.** Components should NOT self-wrap in `<Card>`. The parent composition layer chooses whether to add a Card boundary based on context.
- **Gap over space-y.** Prefer `flex flex-col gap-*` over `space-y-*` for composition wrappers. `space-y-*` is acceptable inside simple linear lists (e.g., CardContent field groups) but not for top-level content layout. SSoT for this rule: `spacing-scale.md`.
- **One padding layer.** Either the container or the content controls padding, never both. See `spacing-scale.md` Anti-Patterns.

## 1b. Content Width Tiers (frame constant, content content-driven)

**The frame width is constant; the readable width lives in the content, keyed by content type.** The page frame (title + description + tabs + page padding, via `PageShell`) spans the SAME width on every page (`max-w-7xl`) so headers and tab bars align identically as the user navigates. The `max-width` that makes content readable is applied on the content panel/card, NOT on the frame.

Why the cap belongs to the content, not the frame: a settings page can hold multiple tabs under ONE header (e.g. App Settings = General form + Notifications toggles + Legal editor). If the cap lived on the frame, switching tabs would make the header jump width. So the cap must vary per panel.

| Content type | Cap | Examples |
|---|---|---|
| Form (text inputs, fields) | `max-w-2xl` | Account Profile/Security/Appearance, App Settings General |
| Toggle / setting-row lists (label + control) | `max-w-3xl` | App Settings Notifications |
| Editor, rich text, data tables | no cap (full `max-w-7xl`) | App Settings Legal, Users table, Audit logs |

Apply the cap on the panel wrapper (the `TabsContent`, or the section's outer container), which leaves the card left-aligned to the same edge as the title:

```tsx
// frame stays 7xl (PageShell default); content capped per tab
<TabsContent value="profile" className="flex max-w-2xl flex-col gap-6">...</TabsContent>
<TabsContent value="notifications" className="flex max-w-3xl flex-col gap-6">...</TabsContent>
<TabsContent value="legal" className="flex flex-col gap-6">...</TabsContent>  {/* full width */}
```

Rules:
- Never narrow the frame to fit the content (do NOT pass a narrow `maxWidth` to `PageShell`). Narrowing is the content's job.
- The cap values are scale tokens (`max-w-2xl/3xl`), compliant with `design-system-enforcement.md` Check 26 (no arbitrary `max-w-[Npx]`).
- A page that is ONLY a wide table or editor needs no content cap (the frame `7xl` is the content width).
- **Skeletons inherit the cap.** A `Suspense` fallback (or any loading skeleton) rendered OUTSIDE the capped panel (e.g. as a fallback at `PageShell` level) must carry the SAME `max-w-*` as the content it replaces, or it visibly escapes the content width while loading. Cap the skeleton's card/panel to match. Canonical: `apps/web/components/account/account-page-skeleton.tsx` (each tab body caps at `max-w-2xl`, mirroring the real panels). Skeletons rendered INSIDE the capped panel already inherit it; no extra cap needed. Generic-vs-custom skeleton decision + construction rules: `loading-skeleton-patterns`.
- Canonical: `apps/web/components/account/account-tabs.tsx` (2xl forms) and `apps/web/components/admin/admin-settings-tabs.tsx` (2xl general, 3xl notifications, full legal).

## 2. Tab Panel Anatomy

`<TabsContent>` has no intrinsic padding. Content structure is the composition layer's responsibility.

### Tabs root

Settings-style pages (content contains forms, cards, or sections): add `className="gap-6"` to `<Tabs>`. This overrides the default `gap-2` which is too tight for section content. Already enforced by `design-system-enforcement.md` Check 7.

### TabsList (responsive)

Always apply these classes for horizontal scroll safety on narrow viewports:

```tsx
<TabsList className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden">
  <TabsTrigger className="flex-none" value="general">
    General
  </TabsTrigger>
  <TabsTrigger className="flex-none" value="security">
    Security
  </TabsTrigger>
</TabsList>
```

### Two panel types

| Panel type     | Use when               | TabsContent className                                                            | Example                           |
| -------------- | ---------------------- | -------------------------------------------------------------------------------- | --------------------------------- |
| Settings panel | Forms, cards, sections | `flex flex-col gap-6` (no Separators) or `flex flex-col gap-8` (with Separators) | admin-settings-tabs, account-tabs |
| Data panel     | Tables with toolbar    | `flex flex-col gap-4` (toolbar + table + pagination)                             | Future: tabbed data views         |

### Grouped rows inside a Card

When a single Card holds setting/toggle rows split into semantic groups (e.g. configurable vs always-on notifications), divide the groups with one `<Separator />` and use `flex flex-col gap-6` on the `CardContent` (stack rhythm), keeping `gap-4` *within* each row. This is the within-card analog of the multi-section dialog pattern (`frontend/modal-sheet-drawer-patterns`), not the panel-level `gap-8`. The separator must carry meaning (a real group boundary), never decorate between every row. Canonical: `apps/web/components/admin/settings-tabs/notifications-tab.tsx`.

### Tab bar (tabbed settings pages)

On tabbed settings surfaces (account, admin settings), the tab bar scrolls with the page content. No sticky behavior (ADR-0066 superseded 2026-04-12). **Primary row:** default `TabsList` (segmented pills on `bg-muted`). Do **not** add `border-b` under the primary row; the rail carries separation. Spacing to content comes from `gap-6` (or similar) on `<Tabs>`.

```tsx
<Tabs className="gap-6" value={tab} onValueChange={...}>
  <TabsList
    className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden"
    aria-label="Account settings"
  >
    <TabsTrigger className="flex-none" value="profile">
      Profile
    </TabsTrigger>
    {/* ... */}
  </TabsList>

  <TabsContent value="profile" className="flex flex-col gap-6">
    {/* content */}
  </TabsContent>
</Tabs>
```

Use **`variant="line"`** only for **secondary** rows inside a panel (e.g., Legal > Terms / Privacy), not for General / Notifications / Legal.

### Secondary tabs (two-level navigation)

When a tab panel needs to navigate between 2-5 sub-sections (e.g., Legal > Terms / Privacy), nest a second `<Tabs>` inside `<TabsContent>` using the built-in `variant="line"`:

```tsx
<TabsContent value="legal">
  <Tabs value={subtab} onValueChange={...} className="gap-6">
    <TabsList variant="line" className="border-border-divider w-full justify-start border-b">
      <TabsTrigger value="terms" className="flex-none data-active:border-transparent data-active:bg-transparent">
        Terms of Service
      </TabsTrigger>
      <TabsTrigger value="privacy" className="flex-none data-active:border-transparent data-active:bg-transparent">
        Privacy Policy
      </TabsTrigger>
    </TabsList>
    <TabsContent value="terms">{/* editor */}</TabsContent>
    <TabsContent value="privacy">{/* editor */}</TabsContent>
  </Tabs>
</TabsContent>
```

**Why these overrides:**
- `variant="line"`: built-in underline style with `after:` pseudo-element indicator. Do NOT manually override TabsList bg/border (that's what caused the pill/box style in an earlier attempt).
- `flex-none` on each trigger: removes the default `flex-1` that stretches triggers to equal widths. Without it, two triggers each fill 50% of the container — looks like a segmented control, not a tab nav.
- `data-active:border-transparent data-active:bg-transparent`: the `TabsTrigger` base styles set `data-active:bg-background data-active:border-input` in light mode. These are not overridden by `variant="line"` for light mode, so the active trigger shows a visible box. These overrides keep only the underline indicator visible.
- `w-full justify-start border-b` on `TabsList`: full width with left-aligned triggers and a bottom border matching the underline indicator position.

**URL state:** Use a secondary nuqs param with `clearOnDefault: true` so the default value never appears in the URL:

```tsx
const [subtab, setSubtab] = useQueryState(
  "subtab",
  parseAsStringLiteral(["terms", "privacy"] as const)
    .withDefault("terms")
    .withOptions({ clearOnDefault: true })
);
```

**Reference implementation:** `apps/web/components/admin/admin-settings-tabs.tsx` `LegalTabContent`

### Tab state

Always URL-driven via nuqs `parseAsStringLiteral`. Never `useState` for tab selection. Tab values use kebab-case.

## 3. Form Anatomy

### Form root

- Full-page forms: `flex flex-col gap-6`
- Dialog/sheet forms (compact density): `flex flex-col gap-4`

### Field unit (atomic)

The smallest form building block: label + input + helper/error text.

```tsx
<div className="grid gap-2">
  <Label htmlFor="email">Email</Label>
  <Input id="email" type="email" />
  <p className="text-muted-foreground text-xs">We'll never share your email.</p>
</div>
```

### Field groups (related fields in a row)

```tsx
<div className="grid grid-cols-2 gap-4">
  {/* field unit */}
  {/* field unit */}
</div>
```

Or responsive: `flex flex-col gap-4 sm:flex-row`

### Submit / actions row

```tsx
<div className="flex justify-end">
  <Button type="submit">Save</Button>
</div>
```

### Form in Card vs bare form

- **Form in Card:** Card provides the visual boundary. `<CardContent className="space-y-4">` for field groups. The `<form>` tag sits inside CardContent.
- **Bare form:** `<form>` tag is the root with `flex flex-col gap-6`. No Card wrapper. Used when the parent layout (e.g., a tab section) already provides visual grouping.

### Setting row (label + toggle/switch)

```tsx
<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
  <div className="min-w-0">
    <Label htmlFor="...">Label</Label>
    <p className="text-muted-foreground text-sm">Description</p>
  </div>
  <Switch className="shrink-0" id="..." />
</div>
```

## 3b. Input with Auxiliary Text (Toolbar Context)

When an input in a flex toolbar has conditional hint, error, or helper text:

1. **Outer wrapper div** controls sizing (e.g., `sm:flex-1`). No `relative`.
2. **Inner `relative` div** wraps the input for icon positioning (search icon, clear button).
3. **Hint/helper `<p>`** sits inside the outer wrapper, outside the inner relative div, in normal document flow with `mt-1`.
4. **Parent toolbar** uses `items-start` (not `items-center`) so sibling controls stay top-aligned when the hint makes the wrapper grow.

```tsx
{
  /* Parent toolbar */
}
<div className="flex flex-wrap items-start gap-3">
  {/* Input with hint */}
  <div className="w-full sm:flex-1">
    <div className="relative">
      <SearchIcon className="absolute top-2.5 left-2.5 ..." />
      <Input className="pl-8" placeholder="Search..." />
    </div>
    {showHint && <p className="text-muted-foreground mt-1 text-xs">Type at least 3 characters</p>}
  </div>

  {/* Sibling controls stay top-aligned */}
  <Select>...</Select>
</div>;
```

Why not `absolute top-full`? When the gap between the toolbar and the next element (e.g., a table) is tight (16px), an absolutely positioned hint overlaps the content below because the text line-height matches the gap.

## 4. Card Ownership Rules

The parent decides whether to wrap content in a Card. The child component should not self-wrap.

| Context                             | Card usage                                                                                                                | Why                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Auth (AuthSplitLayout)              | Optional visual emphasis. Login/signup: bare (minimal friction). Forgot/update-password: Card (signals a distinct flow).  | Intentional design choice per auth flow type |
| Account/settings (PageShell + Tabs) | Parent decides per section. Section headings (`<h3>`) group bare forms. Card wraps "danger zone" or distinct subsections. | Parent controls visual hierarchy             |
| Admin (PageShell)                   | Tables: never in Card (full-width). Filters/toolbars: bare.                                                               | Data-dense pages maximize horizontal space   |

**Exception:** Self-contained list components (e.g., a sessions list with its own header and items) may self-wrap in Card when they are semantically complete units, not fragments composed by a parent. Document the reason with a comment.

**Data table page composition:** Filters + table + pagination must be a single `flex min-w-0 flex-col gap-4` wrapper. Portals (Sheet, Drawer, AlertDialog) stay outside. See `frontend/spacing-scale` (Data Table Page Composition) for the full pattern and anti-patterns.

## 5. Content Density Zones

From Material Design 3: different zones within the same screen have different density needs.

| Zone                | Gap between items                | Internal spacing                               | Touch target                   |
| ------------------- | -------------------------------- | ---------------------------------------------- | ------------------------------ |
| Toolbar             | `gap-3` (12px)                   | `pb-4` before content                          | 36px min (contextual controls) |
| Form (full-page)    | `gap-6` (24px)                   | `gap-2` inside field units                     | 44px min (WCAG 2.5.8)          |
| Form (dialog/sheet) | `gap-4` (16px)                   | `gap-2` inside field units                     | 44px min                       |
| Table               | Table component owns row density | `px-3 py-2` (compact) or `px-4 py-3` (default) | Row-level interaction          |
| Card content        | `space-y-4` inside CardContent   | `space-y-6` between Cards                      | N/A                            |

## 6. Overlay Containers (Dialog, Sheet, Drawer)

Overlay containers use **compact density** because surface area is smaller than full pages.

| Container         | Root padding                 | Internal gap   | Max-width default |
| ----------------- | ---------------------------- | -------------- | ----------------- |
| DialogContent     | `p-6` (shadcn default)       | `gap-6` (grid) | `sm:max-w-md`     |
| SheetHeader       | `p-4`                        | `gap-1.5`      | Per side variant  |
| SheetFooter       | `p-4`                        | `gap-2`        | Per side variant  |
| SheetContent body | None (add `px-4` explicitly) | `gap-4`        | `sm:max-w-sm`     |
| DrawerContent     | Same as Sheet                | `gap-4`        | N/A               |

**Key rules:**

- Single-section dialog forms use `gap-4` (compact). Multi-section dialogs with `<Separator />` use `gap-6` on the form and `gap-4` within each section group — see `frontend/spacing-scale` (Overlay/Modal Spacing) and `frontend/modal-sheet-drawer-patterns` (Multi-section Form Dialog).
- Do NOT override DialogContent `p-6` unless stripping for custom layouts (e.g., `p-0` for full-bleed content).
- Sheet body content (between Header and Footer) needs explicit `px-4` since SheetContent root has no padding.

### Description rows (label + value in Sheet / Drawer / preview panel)

Use a **fixed label column** with values that may wrap (timestamps, IDs, email, JSON previews).

- **Vertical alignment:** `items-start` on the row flex (not `items-center`). If the value wraps, a centered label floats between lines and breaks scanning (WCAG-adjacent: predictable alignment for multi-line content).
- **Label column:** `w-20 shrink-0 text-sm text-muted-foreground` plus **`pt-0.5`** so the cap-height lines up with the first line of body text next to it.
- **Value column:** `min-w-0 flex-1` so flex allows wrapping; add `break-words` or `break-all` for long tokens (URLs, UUIDs, IPs) as needed.

```tsx
<div className="flex items-start gap-2">
  <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-sm">Time</span>
  <span className="min-w-0 flex-1 text-sm">{longFormattedDate}</span>
</div>
```

Single-line rows (icon + short text only) may still use `items-center`; as soon as either side can grow to multiple lines, switch the row to `items-start`.

## 7. Feedback and Inline Containers

| Component             | Spacing rule                                            | Notes                                                                |
| --------------------- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| Alert                 | Use shadcn defaults. No custom `p-*`.                   | Parent's `gap-*` handles separation from siblings                    |
| Toast/Sonner          | Self-contained. No app-level spacing control.           | Toaster renders itself                                               |
| Cookie consent banner | `flex items-center gap-4 p-4` (compact, inline)         | Actions right-aligned via `ml-auto` or `justify-between`             |
| Empty state           | `flex flex-col items-center justify-center gap-2 py-12` | Icon + title + description + optional CTA                            |
| Popover content       | Compact: `p-4 gap-3`                                    | Do not add padding beyond shadcn defaults unless content requires it |

## 8. Navigation and Menu Containers

| Component         | Spacing rule                                 | Notes                                                              |
| ----------------- | -------------------------------------------- | ------------------------------------------------------------------ |
| DropdownMenu      | Use shadcn defaults. No custom item padding. | Group with `DropdownMenuSeparator`, label with `DropdownMenuLabel` |
| Command (palette) | Use shadcn defaults.                         | Only customize `CommandEmpty` message styling                      |
| Breadcrumb        | `gap-2` between items (shadcn default)       | No custom spacing needed                                           |
| Tooltip           | `p-2` (shadcn default). Short text only.     | Never put forms or complex content inside tooltips                 |

## 9. Loading States (Skeletons)

Skeleton layouts must **mirror the real component's spacing exactly**. Use the same `gap-*`, `p-*`, and layout classes as the target component.

| Skeleton type         | Mirrors                    | Layout classes                        |
| --------------------- | -------------------------- | ------------------------------------- |
| DataTableSkeleton     | Table + pagination wrapper | `flex flex-col gap-4`                 |
| Auth form skeleton    | Auth form layout           | `flex flex-col gap-6`                 |
| Account page skeleton | Tab content layout         | `flex flex-col gap-8` (with sections) |

**Key rule:** When creating a new skeleton, copy the layout classes from the real component. Skeletons should be visually indistinguishable from the loaded state in terms of spacing and structure.

## 10. Data Table Cell Spacing

Padding and height live on the HTML table elements (`<td>`, `<th>`, `<tr>`), not on inner wrapper divs. Inner divs handle only layout (flex, gap) of cell content (avatar + text, badge + label).

### Row height

All rows in a table share the same `min-height` to prevent jagged row heights when content varies (e.g., avatar+2-line rows vs plain-text rows).

| Density       | Cell height   | Use for                           |
| ------------- | ------------- | --------------------------------- |
| Compact (sm)  | `h-10` (40px) | Dense data, log tables            |
| Default (md)  | `h-13` (52px) | Admin tables with avatars, badges |
| Spacious (lg) | `h-14` (56px) | Customer-facing, touch-heavy      |

The project default is `h-13` (52px) on `TableCell` (`<td>`). In CSS table layout, `height` on a `<td>` acts as a minimum (the cell grows if content exceeds it). Note: `min-height` on `<tr>` is a no-op in table layout; always set height on `<td>` instead.

### Cell padding

| Element              | Classes     | Notes                                                                   |
| -------------------- | ----------- | ----------------------------------------------------------------------- |
| `TableHead` (`<th>`) | `h-10 px-2` | Fixed height header, no vertical padding needed                         |
| `TableCell` (`<td>`) | `px-3 py-2` | 12px horizontal, 8px vertical. Matches `spacing-scale.md` compact tier. |
| `TableRow` (`<tr>`)  | (none)      | No height/padding on row itself; height enforced on `<td>`              |

### Inner cell content

- Padding goes on `<td>`, never on inner wrapper divs
- Inner divs use `flex items-center gap-3` for avatar+text cells
- Badges provide their own internal padding (`px-2.5 py-0.5`); no extra cell padding for badge columns
- **`align-middle`** on `<td>` (shadcn default) fits **single-line** dense tables: content stays vertically centered in the row.
- **Multi-line cells:** override with **`align-top`** on that column’s `<TableCell className="align-top ...">` and drop `whitespace-nowrap` for that cell (or use `whitespace-normal`). Top alignment keeps the first line of each cell on the same baseline across columns and matches how spreadsheet and admin UIs handle wrapped text. Inner stacks can use `items-start` if the cell mixes avatar + wrapped text.
- Default `whitespace-nowrap` on `<td>` prevents wrapping; combine with `min-w-0 truncate` on text spans when the column must stay one line

### Anti-patterns

- Setting `p-*` on an inner `<div>` inside a cell (double padding with `<td>` padding)
- Different `py-*` values on cells in the same table (breaks row rhythm)
- Using `h-*` (fixed height) instead of `min-h-*` on rows (prevents content from growing when needed)
- Forgetting `min-h-*` on `<tr>`, causing rows to collapse to content height

## General Principle

shadcn primitives have well-designed default spacing. This standard documents what those defaults ARE (so developers know) and only overrides when context demands different density (e.g., dialog forms use `gap-4` instead of `gap-6`). When in doubt, use the shadcn default.

## Cross-references

- `spacing-scale.md`: gap values, page layout tokens, anti-patterns, margin-free components
- `component-patterns.md`: margin-free rule, named exports, Card ownership
- `admin-ui-patterns.md`: toolbar patterns, pagination, cursor vs offset
- `design-system-enforcement.md`: Check 7 (tab spacing), Check 9 (form spacing)
- `typography-spacing-system.md`: font sizes, heading hierarchy
