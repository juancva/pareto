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

## Rules

- **Mobile-first** — write base styles for mobile, add breakpoints up (`md:`, `lg:`)
- **44px minimum touch targets** — buttons, links, interactive elements
- **Don't hide critical features** — only supplementary content
- **Test at 375px minimum** — iPhone SE is the smallest common viewport
- **Tables → Cards** — tables don't scroll well on mobile, use cards instead
- **`max-w-7xl mx-auto`** — contain content width on large screens
- See also: `interactive-states` for touch target requirements
- See also: `modal-sheet-drawer-patterns` for mobile navigation (Sheet)
