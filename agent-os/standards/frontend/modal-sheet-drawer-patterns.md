# Modal, Sheet & Drawer Patterns

When to use which, how to handle portals, and how to avoid the removeChild crash.

> **Analogía:** Como las puertas de una casa — un Dialog es la puerta principal (bloquea todo hasta que la cierres), un Sheet es una puerta corrediza (panel lateral), y un Drawer es un cajón (sube desde abajo en móvil). Cada una tiene su momento.

## When to Use Which

| Component            | When                                                                                              | Content type                               | Example                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------- |
| **AlertDialog**      | Destructive or irreversible action requiring only confirmation (no input)                         | Title + description + Cancel/Action        | "Sign out all devices?", "Deactivate user?"               |
| **Dialog**           | Requires focus: form input, short form, confirmation with typed input                             | Form, short content, text input            | "Deactivate account" (typed DELETE), "Enter payment info" |
| **ResponsiveDialog** | Dialog on desktop, bottom Drawer on mobile; forms or content that should feel native on mobile    | Form, confirmation with optional media     | Auth modal, onboarding step, edit profile                 |
| **Sheet (right)**    | Detail view or form in a sidebar-based layout; persistent panel that preserves table/list context | Rich detail, scrollable form, JSON preview | Audit log detail, edit item panel, filter panel           |
| **Drawer (bottom)**  | Mobile-native confirmation, quick-adjust controls, actions with 1-3 options; touch-first          | 1-3 choice buttons, slider, short form     | "Move goal" slider, "Share" action sheet                  |
| **Drawer (right)**   | Same as Sheet right, but content should be dismissible via drag gesture                           | Same as Sheet right, lighter commitment    | Profile peek panel, dismissible tray                      |
| **Popover**          | Quick info, small contextual menu, date picker, color picker                                      | Short options, picker, tooltip-like        | Filter calendar, notification list                        |

**Quick decision tree:**

1. Is the action DESTRUCTIVE or IRREVERSIBLE (no input needed)? → **AlertDialog**
2. Does it require FULL USER ATTENTION with input? → **Dialog**
3. Should it feel native on mobile (bottom sheet) but centered on desktop? → **ResponsiveDialog**
4. Is there a SIDEBAR in the layout (admin, portal, dashboard)? → **Sheet (right)**
5. Is this a mobile-first touch interaction? → **Drawer (bottom)**
6. Is the content DENSE or SCROLLABLE (8+ fields, lists)? → **Sheet (right)**
7. Small contextual menu? → **Popover**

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
- **Destructive trigger is quiet on the main view, loud only at confirmation.** The Delete/Revoke/Deactivate button on the record view itself is muted (`variant="ghost"` or `"outline"`, often icon-only or in an overflow menu), NOT a full `variant="destructive"` button competing with the primary action. The loud red `variant="destructive"` appears only on the confirm button INSIDE the AlertDialog. Rationale: a prominent destructive button next to Save invites the wrong click; danger should require the deliberate step of opening the dialog. (NQU `actions-have-hierarchy-too`.)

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

### Dialog Variants (shadcn built-in)

shadcn Dialog supports multiple built-in variants through composition (not props). Know when to use each.

#### Form Dialog (edit profile, create record)

Standard dialog with form fields, X close button, Cancel + action-specific submit button.

```tsx
<Dialog open={open} onOpenChange={setOpen}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Edit profile</DialogTitle>
      <DialogDescription>Make changes to your profile here.</DialogDescription>
    </DialogHeader>
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid gap-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" defaultValue={user.name} />
      </div>
      {/* more fields */}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">Cancel</Button>
        </DialogClose>
        <Button type="submit" disabled={isPending}>
          Save changes
        </Button>
      </DialogFooter>
    </form>
  </DialogContent>
</Dialog>
```

**Rules:** Submit text is action-specific ("Save changes", not "Submit"). Single-section forms use `gap-4` (compact density). Close on mutation success via `onOpenChange(false)`.

#### Multi-section Form Dialog (verify → change)

When a dialog splits identity verification from the new value (password change, email change), insert `<Separator />` between sections and use **`gap-6` on the form stack**, **`gap-4` inside each section group**. Canonical: `apps/web/components/account/change-password-dialog.tsx`. Read-only context in the verify block (e.g. current email): `apps/web/components/account/change-email-dialog.tsx`.

```tsx
<form onSubmit={handleSubmit} className="flex flex-col gap-6">
  <FormField name="currentPassword" /* ... */ />

  <Separator />

  <div className="flex flex-col gap-4">
    <PasswordFieldGroup name="password" /* ... */ />
    <FormField name="confirmPassword" /* ... */ />
  </div>

  <DialogFooter>{/* Cancel + action-specific submit */}</DialogFooter>
</form>
```

**Rules:** Do not use `gap-4` on the parent form when a `<Separator />` divides sections — the divider will not read as a section break (same rhythm as adjacent fields). Related fields in one section (new + confirm) stay `gap-4`.

#### Info/Read-only Dialog (share link, display content)

Dialog showing read-only content (URL, code, info). X close button + single Close/Copy action.

```tsx
<Dialog>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Share link</DialogTitle>
      <DialogDescription>Anyone who has this link will be able to view this.</DialogDescription>
    </DialogHeader>
    <Input readOnly value={shareUrl} />
    <DialogFooter>
      <Button onClick={handleCopy}>Copy link</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

**Rules:** Single action button (Copy/Close), no Cancel needed. Input is `readOnly`. Consider auto-select on focus for copy UX.

#### No Close Button Dialog (informational, announcement)

Dialog without the X close button. User closes via backdrop click or Escape. Use for lightweight informational content that does not require explicit user action.

```tsx
<Dialog>
  <DialogContent showClose={false}>
    <DialogHeader>
      <DialogTitle>Feature update</DialogTitle>
      <DialogDescription>We have improved the search experience.</DialogDescription>
    </DialogHeader>
  </DialogContent>
</Dialog>
```

**Rules:** Use sparingly. NEVER for destructive actions or required confirmations (those need explicit Cancel/Confirm). Best for: onboarding tips, feature announcements, passive notifications that are too complex for a toast. User can always close via Escape or backdrop click (Radix built-in).

**Anti-pattern:** Removing close button on a form dialog (traps the user if they want to discard).

#### Scrollable Content with Sticky Footer

For long content (terms, changelogs, legal text) where the footer action must remain visible.

```tsx
<Dialog>
  <DialogContent className="flex max-h-[80vh] flex-col">
    <DialogHeader>
      <DialogTitle>Terms of service</DialogTitle>
      <DialogDescription>Review the terms before accepting.</DialogDescription>
    </DialogHeader>
    <div className="flex-1 overflow-y-auto px-1">{/* long content */}</div>
    <DialogFooter>
      <DialogClose asChild>
        <Button variant="outline">Close</Button>
      </DialogClose>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

**Rules:** `max-h-[80vh]` prevents dialog from exceeding viewport. `flex-col` on DialogContent with `flex-1 overflow-y-auto` on body creates the scroll region. Header and footer stay fixed. Add `px-1` on scroll container to prevent content clipping by scrollbar.

**Anti-pattern:** Using Sheet for content that should be centered (terms, changelogs). Sheet is for side panels, not centered reading content.

#### Decision: Which Dialog Variant?

| Content                         | Variant                  | Close button | Footer               |
| ------------------------------- | ------------------------ | ------------ | -------------------- |
| Form with fields                | Form Dialog              | Yes (X)      | Cancel + Save        |
| Read-only content + copy        | Info Dialog              | Yes (X)      | Copy/Close           |
| Informational, no action needed | No Close Button          | No           | None or single Close |
| Long scrollable content         | Sticky Footer            | Yes (X)      | Fixed at bottom      |
| Destructive confirmation        | AlertDialog (not Dialog) | No           | Cancel + Confirm     |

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

## Bottom Drawer (Mobile-Native Patterns)

Use `Drawer direction="bottom"` when:

- The interaction is mobile-first (touch gesture primary)
- Content fits in < 80vh without scrolling (snap points cover the rest)
- The action is lightweight: 1-3 buttons, a slider, a short confirmation
- Native "action sheet" feel is desired (iOS/Android pattern)

Do NOT use bottom Drawer when:

- Content has more than 4-5 form fields (use Sheet right or Dialog)
- The panel is in a sidebar-based layout (right Sheet is the standard there)
- The content needs horizontal persistence alongside a list/table

**Snap points:** Vaul supports `snapPoints` prop. For content-fit bottom drawers, omit `snapPoints` and rely on `max-h-[80vh]`. For tall content with two natural rest points (preview vs expanded), use `snapPoints={["40%", "80%"]}`.

**Drag handle:** DrawerContent already renders the drag handle for `direction="bottom"` via `group-data-[vaul-drawer-direction=bottom]` CSS. Do NOT add a second handle manually.

## Right Drawer vs Right Sheet

Both `Drawer direction="right"` and `Sheet side="right"` slide in from the right. The difference is gesture behavior:

|                 | Sheet (right)                                           | Drawer (right)                                            |
| --------------- | ------------------------------------------------------- | --------------------------------------------------------- |
| Dismiss gesture | Click overlay or X button                               | Drag left + click overlay or X button                     |
| Intent          | Persistent panel, user commits to closing               | Dismissible panel, lightweight peek                       |
| Sizing          | `sm:max-w-sm` default, `sm:max-w-lg` in sidebar layouts | `sm:max-w-sm` default                                     |
| Use when        | Admin detail views, form panels in sidebar layouts      | Profile previews, notification trays, dismissible details |

**Rule:** In sidebar-based admin/portal layouts, always use Sheet right (not Drawer right). The drag gesture on Drawer right is unexpected when a sidebar is present.

## ResponsiveDialog Pattern

Dialog on desktop, bottom Drawer on mobile. Official shadcn recommendation. Use when the same content should feel centered/modal on desktop but native (bottom sheet) on mobile.

**Implementation:** `components/responsive-dialog.tsx`. Uses `useIsMobile()` from `hooks/use-mobile.ts`.

**When to use ResponsiveDialog vs always-Dialog:**

| Scenario                                   | Use                                                              |
| ------------------------------------------ | ---------------------------------------------------------------- |
| Auth modal (login/signup forms)            | ResponsiveDialog (mobile users benefit from native bottom sheet) |
| Short forms (1-3 fields)                   | ResponsiveDialog (responsive treatment improves mobile UX)       |
| Destructive confirmations                  | AlertDialog (simpler, works well on all breakpoints)             |
| Admin detail panels in sidebar layout      | Sheet right (regardless of device)                               |
| Input-required confirmation (typed DELETE) | Dialog (always centered, keeps focus)                            |

**Hydration:** `useIsMobile()` returns `false` on first render (SSR). On mobile devices, Dialog briefly renders before switching to Drawer. This matches shadcn's official example behavior.

## Typography Inside Overlays

| Element                     | Classes                                                               | Notes                                                           |
| --------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------- |
| Title (all 4 overlay types) | `font-heading text-base font-semibold leading-none tracking-tight`    | Standardized by ADR-0053                                        |
| Description                 | `text-sm text-muted-foreground`                                       | All 4 overlay types                                             |
| Body text                   | `text-sm text-foreground`                                             | Same as page body; no size reduction inside overlays            |
| Form labels                 | `text-sm font-medium` (via Label component)                           | Do not override Label's default weight inside dialogs           |
| Form field values           | `text-sm` (via Input/Select default)                                  | Overlay density does not change input typography                |
| Code / JSON blocks          | `text-xs font-mono`, `bg-muted max-h-64 overflow-auto rounded-md p-4` | For before/after diffs, debug output                            |
| Section subheadings         | `text-sm font-medium`                                                 | Use sparingly; only when overlay has multiple distinct sections |
| Error messages              | `text-sm text-destructive`                                            | Same as page error messages                                     |
| Muted helper text           | `text-xs text-muted-foreground`                                       | For field hints, timestamps, metadata                           |

## Dialog and AlertDialog Spacing

The Internal Spacing section above covers Sheet/Drawer. For Dialog and AlertDialog:

- `DialogContent`: `p-6` (shadcn default). Override to `p-0` only for custom full-bleed layouts (e.g., AuthModal).
- `DialogHeader`: `flex flex-col gap-2` (default). No explicit padding needed; `DialogContent`'s `p-6` handles edges.
- `DialogFooter`: `flex flex-col-reverse gap-2 sm:flex-row sm:justify-end` (default).
- Forms inside Dialog — **single section** (no `<Separator />`): `flex flex-col gap-4` (compact density).
- Forms inside Dialog — **multi-section** (with `<Separator />`): `flex flex-col gap-6` on the form; `gap-4` within each section group. See Form Dialog variants above and `frontend/spacing-scale` (Overlay/Modal Spacing).
- `AlertDialogContent`: `p-6` grid (same as Dialog).
- `AlertDialogContent size="sm"`: stays at `max-w-xs` (320px) on all breakpoints with centered text and grid 2-col footer. Avoid for admin/desktop contexts (feels like iOS alert, not web app). Reserve for mobile-only surfaces if needed. Default `size="default"` (left-aligned text, `sm:max-w-lg`) is the standard for all confirmation dialogs.

## Confirm Dialog Copy & Emphasis

Applies to all `AlertDialog` confirmation flows in admin and portal surfaces.

### Title

Sentence case, verb + object: "Change email", "Deactivate user", "Reset password". Never "Are you sure?" or "Confirm action" (too generic).

### Description emphasis

`AlertDialogDescription` renders as `text-muted-foreground`. To highlight variable values (email, name, identifier) use:

```tsx
<span className="text-foreground font-medium">{value}</span>
```

Never use bare `<strong>` inside a description — it adds bold but inherits the muted color, producing "bold gray". Never use `text-foreground` alone without `font-medium` (insufficient contrast).

### Action button label

Imperative verb matching the title: "Change email", "Deactivate", "Reactivate", "Send reset email". Never "Yes, ...", "Confirm", or "OK" — these are ambiguous and break keyboard shortcut scanning.

### Cancel button label

Always "Cancel". Never "Skip", "No", "Dismiss", or "Go back" unless the cancel has a side-effect, in which case describe the effect.

### Destructive actions

Action button uses `variant="destructive"` (Deactivate, Delete, Remove). Informational or reversible actions (email change, password reset) use the default primary variant.

### Sequential dialogs (confirm interrupting a form)

When a confirm dialog appears from within an open form dialog, **hide the parent** while the confirm is visible — never stack two overlays. Use `open={isFormOpen && !isConfirmOpen}` on the parent so it disappears (stays mounted, form state preserved). On Cancel the parent reappears automatically.

```tsx
// Parent hides while confirm is shown; form state is preserved (component stays mounted)
<Dialog open={user !== null && !showEmailConfirm} onOpenChange={...}>
  ...
</Dialog>

<AlertDialog open={showEmailConfirm} onOpenChange={...}>
  ...
</AlertDialog>
```

Cancel in this pattern is a pure no-op: `setShowEmailConfirm(false)`. No mutations, no toast.

## Rules

- **Portal cleanup on unmount** — `useEffect(() => () => setOpen(false), [])` always
- **Title required** — visible `DialogTitle` or `className="sr-only"`
- **No nested modals** — use state machine for sequential dialogs
- **Cancel always available** — never trap the user
- **Close on mutation success** — `onOpenChange(false)` after mutateAsync
- **Disable submit while pending** — prevent double submissions
- See also: `interactive-states` for button states during mutations
- See also: `react-anti-patterns` for conditional rendering + portal pitfalls
