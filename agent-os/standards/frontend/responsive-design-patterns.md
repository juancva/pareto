# Responsive Design Patterns

Mobile-first. Tailwind breakpoints. Test on real devices.

## Tables → Cards on Mobile

```tsx
// Desktop: table | Mobile: stacked cards
<div className="hidden md:block">
  <Table>...</Table>
</div>

<div className="md:hidden space-y-4">
  {rows.map(row => (
    <Card key={row.id}>
      <CardContent className="p-4">
        <p className="font-medium">{row.name}</p>
        <p className="text-muted-foreground text-sm">{row.status}</p>
      </CardContent>
    </Card>
  ))}
</div>
```

## Show/Hide Content

```tsx
<div className="hidden lg:block">Desktop sidebar</div>
<div className="lg:hidden">Mobile bottom nav</div>
```

**Don't hide critical functionality.** Only hide supplementary content (sidebar stats, secondary columns, decorative elements).

## Horizontal overflow prevention (Pareto)

Most unwanted **page-level** horizontal scroll in admin/dashboard UIs comes from a short list of patterns. Fix these first before chasing edge cases.

**Ordered by frequency / impact:**

1. **Horizontal strips with `whitespace-nowrap`** (tabs, pills, segments): default shadcn `TabsList` is `inline-flex w-fit` with **`justify-center`**; triggers use `nowrap` and often **`flex-1`**. On narrow viewports, **`justify-center` centers the whole row inside the scrollport**, so the first tab can sit off the left edge and feel unreachable when scrolling. **`flex-1` on triggers** fights content-sized scrolling. **Fix:** root `<Tabs className="min-w-0 w-full …">`, `<TabsList className="max-w-full justify-start overflow-x-auto overflow-y-hidden no-scrollbar …">`, and each `<TabsTrigger className="flex-none">` (or equivalent) so the strip scrolls from the logical start. Do not wrap tabs to a second row. See **Mobile behavior** in `navigation-patterns` and `scrollbar-overflow-patterns` for the canonical recipe.
2. **`flex` rows with `justify-between` (label + Switch/Button):** the text column defaults to `min-width: auto` and refuses to shrink. **Fix:** `min-w-0` on the text wrapper; `shrink-0` on the control; stack on small screens when copy is long: `flex-col gap-4 sm:flex-row sm:items-center sm:justify-between`.
3. **Filter/action toolbars:** one row of many fixed-width controls. **Fix:** `flex flex-wrap items-center gap-3` (or responsive grid). See `admin-ui-patterns` for dense admin tables.
4. **Wide tables:** project `Table` wraps with `overflow-x-auto` (scroll stays on the table block). If the **document** still scrolls horizontally, look for tabs/toolbars first. For best mobile UX, prefer **Tables → Cards** (section above).
5. **`100vw` / full-bleed:** can exceed layout width when scrollbars appear; prefer `w-full` / `max-w-full` on the constrained ancestor.
6. **Long unbroken strings** (URLs, IDs): `break-all` or `truncate` as appropriate.
7. **Large negative margins / absolute positioning:** verify nothing extends past the viewport.

**Snippet: scrollable tab strip (settings-style page)**

```tsx
<Tabs className="w-full min-w-0 gap-6" value={tab} onValueChange={setTab}>
  <TabsList
    className="no-scrollbar max-w-full justify-start overflow-x-auto overflow-y-hidden"
    aria-label="Sections"
  >
    <TabsTrigger className="flex-none" value="general">
      General
    </TabsTrigger>
    {/* … */}
  </TabsList>
  <TabsContent value="general" className="space-y-6">
    {/* … */}
  </TabsContent>
</Tabs>
```

**Snippet: label + control row**

```tsx
<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
  <div className="min-w-0">
    <Label htmlFor="x">Title</Label>
    <p className="text-muted-foreground text-sm">Description copy.</p>
  </div>
  <div className="shrink-0">
    <Switch id="x" />
  </div>
</div>
```

**Snippet: toolbar**

```tsx
<div className="flex flex-wrap items-center gap-3">{/* filters, actions */}</div>
```

**Verification:** at **375px** width (and with app sidebar collapsed/expanded if present), confirm the document root does not gain horizontal overflow (DevTools layout overflow indicator).

See also: `navigation-patterns` (tabs mobile), `scrollbar-overflow-patterns` (when to hide vs show scrollbars), `admin-ui-patterns` (tables, pagination, `min-w-0` + `truncate`).

## Rules

- **Mobile-first** — write base styles for mobile, add breakpoints up (`md:`, `lg:`)
- **44px minimum touch targets** — buttons, links, interactive elements
- **Don't hide critical features** — only supplementary content
- **Test at 375px minimum** — iPhone SE is the smallest common viewport
- **Tables → Cards** — tables don't scroll well on mobile, use cards instead
- **`max-w-7xl mx-auto`** — contain content width on large screens
- See also: `interactive-states` for touch target requirements
- See also: `modal-sheet-drawer-patterns` for mobile navigation (Sheet)
