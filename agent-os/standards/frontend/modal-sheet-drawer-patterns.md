# Modal, Sheet & Drawer Patterns

When to use which, how to handle portals, and how to avoid the removeChild crash.

> **Analogía:** Como las puertas de una casa — un Dialog es la puerta principal (bloquea todo hasta que la cierres), un Sheet es una puerta corrediza (panel lateral), y un Drawer es un cajón (sube desde abajo en móvil). Cada una tiene su momento.

## When to Use Which

| Component   | When                                            | Example                                          |
| ----------- | ----------------------------------------------- | ------------------------------------------------ |
| **Dialog**  | Confirmation, critical input, requires decision | "Delete this item?", "Enter payment info"        |
| **Sheet**   | Detailed view, form, settings panel             | "Edit profile", "Filter options", "Item details" |
| **Drawer**  | Mobile alternative to Sheet                     | Same as Sheet but mobile-only (bottom)           |
| **Popover** | Quick info, small menus, tooltips               | "More options", date picker, color picker        |

**Decision:**

- Needs full attention? → **Dialog**
- Side panel with details? → **Sheet**
- Mobile bottom panel? → **Drawer**
- Small contextual menu? → **Popover**

## Portal Cleanup (Critical — Prevents Crashes)

Radix UI (used by shadcn) renders Dialogs, Sheets, Popovers in portals. If the parent component unmounts while the portal is open, React throws `removeChild` errors.

```tsx
// ❌ BAD — portal stays open after unmount → crash
function ItemCard({ item }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger>Edit</SheetTrigger>
      <SheetContent>...</SheetContent>
    </Sheet>
  );
}

// ✅ GOOD — close portal on unmount
function ItemCard({ item }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    return () => {
      setOpen(false);
    };
  }, []);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger>Edit</SheetTrigger>
      <SheetContent>...</SheetContent>
    </Sheet>
  );
}
```

**Rule:** Any component with a Radix portal `open` state MUST close it in a useEffect cleanup.

## Accessibility (Required)

```tsx
// ✅ Every Dialog/Sheet needs:
<Dialog>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Delete Item</DialogTitle> {/* Required — screen reader */}
      <DialogDescription>
        {" "}
        {/* Required — context */}
        This action cannot be undone.
      </DialogDescription>
    </DialogHeader>
    {/* content */}
    <DialogFooter>
      <DialogClose asChild>
        <Button variant="outline">Cancel</Button> {/* Always provide cancel */}
      </DialogClose>
      <Button onClick={handleDelete}>Delete</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

```tsx
// If you can't show a visible title, use sr-only:
<DialogTitle className="sr-only">Edit Profile</DialogTitle>
```

**Rules:**

- Every Dialog/Sheet MUST have a `DialogTitle` (visible or sr-only)
- Every destructive action needs a `DialogDescription` explaining consequence
- Always provide a Cancel/Close option
- Focus is auto-trapped by Radix — don't interfere

## Stacking (Avoid It)

```tsx
// ❌ BAD — Dialog opens another Dialog (confusing, z-index issues)
<Dialog>
  <DialogContent>
    <Dialog>  {/* Nested dialog — don't */}
      <DialogContent>...</DialogContent>
    </Dialog>
  </DialogContent>
</Dialog>

// ✅ GOOD — close first, then open second
const [activeDialog, setActiveDialog] = useState<'edit' | 'confirm' | null>(null);

<Dialog open={activeDialog === 'edit'} onOpenChange={(open) => setActiveDialog(open ? 'edit' : null)}>
  <DialogContent>
    <Button onClick={() => setActiveDialog('confirm')}>Delete</Button>
  </DialogContent>
</Dialog>

<Dialog open={activeDialog === 'confirm'} onOpenChange={(open) => setActiveDialog(open ? 'confirm' : null)}>
  <DialogContent>Are you sure?</DialogContent>
</Dialog>
```

## Common Patterns

### Confirmation Dialog (Reusable)

```tsx
function ConfirmDialog({ open, onOpenChange, title, description, onConfirm, destructive = false }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button variant={destructive ? "destructive" : "default"} onClick={onConfirm}>
            Confirm
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

### Sheet with Form (Close on Success)

```tsx
function EditSheet({ item, open, onOpenChange }) {
  const mutation = useMutation({ ... });

  const handleSubmit = async (data) => {
    await mutation.mutateAsync(data);
    onOpenChange(false); // Close sheet on success
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Edit {item.name}</SheetTitle>
        </SheetHeader>
        <form onSubmit={handleSubmit}>
          {/* fields */}
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save'}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
```

## Sizing Strategy

| Overlay          | Default height            | Appropriate for                                          |
| ---------------- | ------------------------- | -------------------------------------------------------- |
| Bottom Drawer    | Content-fit (snap points) | Detail views, confirmations, sparse fields (< 8 fields)  |
| Right/Left Sheet | Full viewport             | Lists, forms, dense detail views with scrollable content |
| Dialog           | Content-fit               | Actions, confirmations, short forms                      |

**Anti-pattern:** Right Sheet with fewer than 8 fields and no scrollable content, unless it is inside a sidebar layout (see below).

**Sidebar layout rule:** In any portal with a sidebar (admin, user portal, dashboard), Right Sheet is the default overlay for detail views, regardless of content density. The sidebar establishes a left-to-right visual hierarchy; a right sheet preserves the user's context (table, list, or dashboard behind it). On mobile (where the sidebar collapses to hamburger), the sheet must go full-screen: `w-full sm:max-w-lg`. This applies to all sidebar-based layouts, not just admin tables.

## Overlay Fade Timing

All overlay backdrops (DialogOverlay, SheetOverlay, DrawerOverlay, AlertDialogOverlay) must include `duration-100` for consistent fade-in/fade-out animation speed. Without it, the fade feels abrupt compared to overlays that have it.

**Standard className for all overlays:**

```
fixed inset-0 z-50 bg-black/50 duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0
```

`DialogOverlay` additionally includes `isolate` (stacking context for centered content panels).

## Dialog Vertical Positioning (Optical Center)

`DialogContent` and `AlertDialogContent` use `top-[45%]` instead of `top-1/2`. This is the **optical center** pattern: the geometric center (50%) reads visually low because human perception is biased toward the upper half of the visual field. The ~5% upward shift produces perceived vertical balance.

- Applies to: Dialog, AlertDialog (centered overlays)
- Does NOT apply to: Sheet, Drawer (anchored to edges, not centered)
- The `-translate-y-1/2` stays unchanged (shifts by half the element height for proper centering at the anchor point)

**Anti-pattern:** `top-1/2 -translate-y-1/2` on Dialog/AlertDialog (dead center, reads as visually low).

## Backdrop Intensity

| Context                           | Recommendation          |
| --------------------------------- | ----------------------- |
| Sheet/Drawer over primary content | `bg-black/50` (no blur) |
| Popover/tooltip                   | `bg-black/10` or none   |
| Full-screen modal                 | `bg-black/60` (no blur) |

**No blur on overlays.** Backdrop blur (`backdrop-blur-*`) adds visual noise and performance cost. A solid dark overlay is cleaner and matches modern app patterns (Linear, Vercel, GitHub). Only use blur for specific decorative effects, not standard overlays.

**Anti-pattern:** `bg-black/10` on a Sheet overlay. Too subtle to establish visual hierarchy.

## Internal Spacing

SheetHeader, body content, and SheetFooter must share consistent horizontal padding. SheetContent uses `gap-4` between its flex children, so header and footer must NOT use full `p-4` (which would double the spacing).

- SheetHeader: `px-4 pt-4` (no bottom padding; parent `gap-4` handles separation)
- SheetFooter: `px-4 pb-4` (no top padding; parent `gap-4` handles separation)
- Body content: explicit `px-4` wrapper (no `pb-6` or other asymmetric padding; use `pb-4` for consistency)
- JSON/code blocks inside sheets: `max-h-64 overflow-auto rounded-md p-4`

## Rules

- **Portal cleanup on unmount** — `useEffect(() => () => setOpen(false), [])` always
- **Title required** — visible `DialogTitle` or `className="sr-only"`
- **No nested modals** — use state machine for sequential dialogs
- **Cancel always available** — never trap the user
- **Close on mutation success** — `onOpenChange(false)` after mutateAsync
- **Disable submit while pending** — prevent double submissions
- See also: `interactive-states` for button states during mutations
- See also: `react-anti-patterns` for conditional rendering + portal pitfalls
