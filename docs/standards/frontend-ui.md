# Frontend UI (web: Next.js + shadcn)

> Cross-links: [data-fetching.md](data-fetching.md) · [database.md](database.md)

---

## 1. Component sourcing order

`shadcn/ui` → `Supabase UI` → `shadcnblocks` → `Vercel AI Elements` → `Magic UI` → Custom (last resort, show evidence). Install via CLI only (`pnpm dlx shadcn@latest add <name>`). Extend via **variants**, not wrapper components.

Unstyled primitives come from **`radix-ui`**: `apps/web/components.json` uses the `radix-vega` style. `@base-ui/react` is not installed. Do not change the preset on its own, because the generated imports would stop matching, and never mix two primitive libraries in one component.

Auth forms are custom. Do not install the Supabase UI auth components: they bring their own browser client, which duplicates ours and handles cookies a second way next to `proxy.ts`.

```tsx
// ✅ variant  /  ❌ wrapper
<Button variant="destructive">Delete</Button>   // GOOD
<DeleteButton>Delete</DeleteButton>             // BAD, wrapper proliferation
```

---

## 2. Design tokens and dark mode

Semantic tokens only. Never hardcode colors.

```tsx
// ✅  bg-background text-foreground border-border text-muted-foreground
// ❌  bg-white text-black border-gray-200 bg-blue-500
```

Dark mode: CSS variables + `next-themes` (`defaultTheme="system"`). Use `dark:` variants; never conditionally render different components by theme (narrow mounted-gate exception in §7).

Tailwind v4 token add (3 files must be atomic): define in `:root`/`.dark`, register in `@theme inline {}`. OKLCH. Never `tailwind.config.ts`. One `--radius` drives the scale via `calc()`.

---

## 3. Component patterns

**Named exports** always. Exception: `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx` (Next.js requires default).

**Extensible signature:** `React.ComponentPropsWithoutRef<"div">` + `cn()`. Never template literals for className merging.

**Split threshold:**

| Signal                 | Action                                    |
| ---------------------- | ----------------------------------------- |
| > 150 lines            | Split                                     |
| > 3 responsibilities   | Extract hook/sub-component                |
| Same pattern 3+ places | Extract reusable component                |
| Same pattern 2 places  | Flag + ask (extract if clearly universal) |
| > 5 primitive props    | Group into object prop or compose         |

Template/boilerplate exception: extract at 2 occurrences for universally recurring patterns (loading/error/empty states).

**Margin-free components:** no `mt-*`/`mb-*` on root. Parent controls gap via `flex flex-col gap-*`.

**Card ownership:** parent wraps in `<Card>`; children do not self-wrap except semantically complete units (document reason). `Card` with only `CardContent`: add `py-0` to avoid double-padding.

**Monorepo:** UI lives in `apps/web/` (shadcn). Packages hold hooks (`packages/hooks/`), validators and types, never UI components.

---

## 4. Layout and spacing

**8px grid.** Page padding via `PageShell` (`px-4 py-6 lg:px-6 lg:py-8`; `maxWidth` 2xl forms / 5xl tables). `gap-*` over `space-y-*`. Sidebar layouts: use `lg:` for filter rows (viewport − sidebar ≈ 428px; `sm:` fires too early).

Sidebar containment: `h-svh overflow-hidden` on sidebar wrapper (not `min-h-svh`); only `main#main-content overflow-y-auto` scrolls. `scrollToTop` targets `#main-content`.

Tailwind v4 container: explicit `@utility container` in `globals.css` required (v4 dropped v3 built-in).

Marketing layout: `flex min-h-svh flex-col` + `main flex-1`. Never `py-*` on `<main>`, split `pt-8 pb-16` per section. Footer `py` = navbar `py` when divider present (1:1 default); ratio table (≤1:3) is no-divider case only. Do not refactor vendor marketing layout without a stated reason.

---

## 5. Interactive states and cursor

Required states per element: disabled (grayed + `cursor-not-allowed` + tooltip WHY), loading, error, touch ≥ 44px, `focus-visible` ring, cursor affordance.

**Cursor affordance (Tailwind v4 gotcha):** ONE global rule only:

```css
/* apps/web/app/globals.css, @layer base */
button:not(:disabled),
[role="button"]:not(:disabled) {
  cursor: pointer;
}
```

- ❌ Never `cursor-pointer` per-component on `<button>` or `<a>`.
- ✅ Allowed: `cursor-pointer` on clickable `<TableRow>` (+ `tabIndex={0}` + `onKeyDown`) and `<Label>` over hidden radio/checkbox.
- `cursor-default` = suppress I-beam on non-selectable metadata only.
- **NEVER pair `cursor-default` with `pointer-events-none`**, unhoverable element never renders its own cursor; class is dead code.

---

## 6. Modals, sheets, drawers

`AlertDialog` destructive confirm · `Dialog` focused form · `Sheet` right detail · `Drawer` mobile bottom (not installed: add it with `pnpm dlx shadcn@latest add drawer` when needed).

Rules: no nested modals (state machine to sequence); every `DialogContent`/`SheetContent` needs `DialogTitle` + `DialogDescription` (`sr-only` when visual title exists); destructive trigger muted on main surface.

Portal cleanup (prevents Radix `removeChild` error):

```tsx
useEffect(() => () => setOpen(false), []);
```

---

## 7. Dark mode mounted-gate (narrow carve-out)

`useState(false)` + `useEffect(setMounted)` only for: (1) components reading `useTheme()` for markup decisions, (2) Client Components inside streamed `Suspense`. Show skeleton until mounted. NOT a license for theme-conditional rendering.

---

## 8. Forms

One Zod schema per form. When the server validates the same input, both use one schema from `packages/validators`: client = UX, server = security. RHF for 3+ fields; `useActionState` for 1-2 field actions. Validate with `mode: "onTouched"`: the first error appears when the user leaves the field, not while typing, and then updates live. A form with a link or a second button under a field has `onMouseDown={keepFocusOnPress}`: without it, the error that appears on the press moves the link, and the first click is lost. `aria-required` always: `globals.css` draws the asterisk from it. It also keeps every dialog inside the screen, with its own scroll.

**Where an error goes**, first that fits: the field it is about; an Alert inside the form or dialog, which stays open; a toast, when the action has no form; the error screen (`ErrorState`) with Retry and the reference, when the content could not load. Text always from `errorText()` (`observability-logging.md` section 5).

Field persistence: in a form with a Save button nothing persists before Save, files included, and if the upload fails the other fields are not saved either. A single toggle without a Save button may save `onChange`. Re-entrancy: `isLoading` early return + `useRef` mirror; reset in `finally`. Controlled-input sync: gate `useEffect` with `document.activeElement !== inputRef.current` to avoid wiping in-progress typing.

---

## 9. Tables, filters, pagination

**Table composition (one wrapper):**

```tsx
<div className="flex min-w-0 flex-col gap-4">
  <Toolbar />
  {/* search + filters */}
  <div className="rounded-md border">
    <Table />
  </div>
  <DataTablePagination /> {/* portals (Sheet/Dialog) live outside */}
</div>
```

Search mandatory on all data tables. Escape `\ % _`, reset page on new search; UUID search: detect the UUID pattern and compare with equality, never `id::text ILIKE` ([database.md](database.md) § Query Anti-Patterns). Debounce/minLength values and the `placeholderData` focus-keeping mechanics are owned by [data-fetching.md](data-fetching.md) § Search hook.

Filter layout: 1-3 inline · 4-6 hybrid (inline + `Filters(N)` Sheet) · 7+ full Sheet with Apply.

**Scrollbar classification:** A (chrome) = `no-scrollbar` · B (transient) = styled · C (data/pre) = visible bar. Use `TableWithOverflowHint` for admin data tables (`ResizeObserver` hint when `scrollWidth > clientWidth + 8`).

**Pagination:**

- Offset (admin/search): `DataTable` with `DataTablePagination`, 10 rows by default. `DataTable` never sorts, filters or pages by itself: the RPC does. Controls `basis-full justify-between` below `lg`.
- Cursor (audit logs/feeds): `CursorPagination`. Never offset for append-only tables.
- Response envelope contract: [data-fetching.md](data-fetching.md) (flat snake_case).

Never `.limit(10000)`. Offset always depth-limited (~50 pages) + bounding filters.

---

## 10. Admin UI patterns

Badge helpers in `apps/web/lib/admin/utils.ts`:

| Role/Status | Variant       | Audit actions                        |
| ----------- | ------------- | ------------------------------------ |
| admin       | `default`     | always `secondary` (uniform neutral) |
| standard    | `secondary`   |                                      |
| active      | `outline`     |                                      |
| deactivated | `destructive` |                                      |

Settings tabs are route segments (`/admin/settings/legal`, `/portal/account/profile`): a `[[...tab]]` page and `components/route-tabs.tsx`, never `?tab=` or `useState`, so each tab has its own link, title and breadcrumb. Each tab is a separate component.

Destructive actions: `AlertDialog` only (title + email/name + consequences + `isPending` confirm). Never `window.confirm()`.

Audit log: the RPC or Server Action that makes the change writes the row. Never import `logAudit` in `"use client"`.

---

## 11. Navigation

Pages that exist in both areas (`/admin/account`, `/portal/account`) render one shared component, and `use-nav-state.ts` resolves their links: the area the user is in wins. The user menu of an app admin links to the portal too, because an admin can belong to organizations. Never answer an area redirect with `permanent: true`: browsers cache it for good, and the route may need a page later. User-menu in `useNavMenuItems`. Breadcrumbs leave out the area root, because it is not a page the user chose. Mobile: `useSidebar().setOpenMobile(false)` on navigation.

Tabs overflow: `TabsList`, `max-w-full justify-start overflow-x-auto overflow-y-hidden no-scrollbar`; triggers `flex-none`. Default `justify-center flex-1` hides first tab at narrow widths.

URL state: **nuqs**. `history:'push'` for discrete changes such as applying a filter, `history:'replace'` for continuous input and normalization; `shallow:false` when server reads `searchParams`; `debounce(300)` search. Param keys kebab-case. Never tokens/PII/session IDs in URLs.

---

## 12. Accessibility (WCAG 2.2 AA)

Min bar: contrast ≥ 4.5:1 (3:1 large/UI), keyboard-reachable, status = icon + text + color (never color alone), label every input, `focus-visible` rings. Touch targets ≥ 44×44 px (`size-11`; dense tables may use `size-8` if action also on context menu, comment required). Semantic HTML first; ARIA only to augment.

Every `Dialog`/`Sheet`: `DialogTitle` + `DialogDescription`. Skip-to-content as first focusable element.

---

## 13. Page metadata

Every `page.tsx` exports `metadata` or `generateMetadata`. Root layout template: `%s | AppName`. `metadata.title` wording and casing = page `<h1>`.

---

## 14. Marketing images (MANDATORY)

First above-the-fold `<Image>` in every marketing route MUST set `priority` + `sizes`. Hero logos count. Missing priority defers LCP 1-2 s on mobile.

```tsx
// ✅  <Image src={hero} priority sizes="(max-width:768px) 100vw, 50vw" alt="..." />
// ❌  <Image src={hero} alt="..." />, missing priority on LCP image
```

---

## 15. Miscellaneous

- **Dates:** format with `formatDate*` from `@repo/utils` and the zone from `useViewerTimeZone()`. It gives UTC while the page hydrates and then the zone of the person, so server and browser print the same text. `components/viewer-time.tsx` has `LocalDateTime`, and `RelativeTime`, which shows the date until the page is hydrated.
- **SVG + dark mode:** inline React SVG `fill="currentColor"` for theme-adaptive logos; `next/image` for photos. Decorative `aria-hidden`; meaningful `aria-label` on parent.
- **Semantic HTML `@layer base`:** element defaults in `apps/web/app/globals.css`. Do NOT base-style `<p>`, Radix `TooltipContent` uses naked `<p>` (dark, `text-xs`); opt into prose via `.prose`.
- **Transactional emails:** [integrations.md](integrations.md) § Transactional email.
- **Toast (sonner):** one `<Toaster>` root, `top-right` always (bottom blocked by mobile nav). Toast = the result of an action without a form, not form validation or page-load errors. Destructive: soft delete + 6 s undo.
- **`Button asChild` + `Link` in RSC** renders empty HTML (Slot.Root); add `"use client"`.
- **`browser-image-compression` hangs on SVG:** early-return `if (file.type === 'image/svg+xml')`. Keep `useWebWorker: false` in `packages/storage`: the worker hangs inside a Radix dialog.
- **`sessionStorage` persists across auth:** clear filters on logout, or the next user on that tab sees them. Clamp a restored page number to the pages that exist.
- **A component whose root differs between loading and loaded** (skeleton or form) and sits inside a streamed `Suspense` needs the mounted gate of section 7. `HydrationBoundary` fills the cache but does not prevent the mismatch.
- **Truncated text in a flex row** needs `min-w-0` on its flex parent, or the column grows instead of cutting the text.
- **A skeleton takes the same prop that chooses the real content** (the active tab, the step), as `account-page-skeleton.tsx` does. Otherwise every state flashes the shape of the first one.
- **`<legend>` ignores `gap`** inside a flex or grid `<fieldset>`: use a `<div role="group">` with `aria-labelledby`.
- **UI text capitalization:** sentence case default (nav/buttons/labels/toasts); proper nouns/acronyms keep caps; UGC never re-cased.
