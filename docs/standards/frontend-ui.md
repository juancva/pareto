# Frontend UI

Tokens, dark mode colors, typography and casing: [DESIGN.md](../../DESIGN.md).

The modules that a section says to copy are examples: if none fits, say so instead of forcing it.

## 1. Where a component comes from

In this order: one that exists in `apps/web/components/`, `shadcn/ui`, another registry of the shadcn CLI, and your own last. Change the look with a variant (`<Button variant="destructive">`), not with a wrapper component.

Unstyled primitives come from `radix-ui`: `apps/web/components.json` uses the `radix-vega` style. Do not change that preset on its own, because the generated imports would stop matching, and never mix two primitive libraries in one component.

Do not install the auth components of Supabase UI: they bring their own browser client, which handles cookies a second way next to `proxy.ts`.

## 2. Theme

The theme comes from CSS variables and `next-themes`, and follows the system by default. Style with tokens or `dark:`, and do not render different components by theme. A component that reads `useTheme()` for its markup needs the gate of section 7.

## 3. Components

- Named exports, except where Next.js needs a default one.
- Accept `className` only when a caller passes it, and merge it with `cn()`, never with a template literal.
- Lint limits a function to 80 lines: extract a hook or a component. The same pattern in three places becomes one component; loading, error and empty states already at two.
- No outer margin on the root of a component. The parent sets the space with `gap-*`.
- The parent wraps in `<Card>`; a child does not wrap itself. A `Card` with only `CardContent` needs `py-0`, or the padding doubles.
- UI lives in `apps/web`, never in `packages/`.

## 4. Layout

- Page content goes inside `PageShell` (`apps/web/components/page-shell.tsx`), which owns width and padding and centers the content, so a wide screen leaves the same space on both sides. A form is limited to `max-w-2xl` inside it.
- Only `main#main-content` scrolls in the app. The sidebar wrapper has `h-svh overflow-hidden`; `min-h-svh` would make the page scroll instead. To go back to the top, scroll `#main-content`, not the window.
- A screen that needs the whole window, such as the email editor, is listed in `fillsTheScreen()` (`apps/web/lib/routes.ts`). There `AppFrame` leaves out the sidebar and the header of the app, and the screen brings its own header with a way back.
- A row of filters and buttons wraps by the width of its content, with `@container` and `@min-[44rem]:`, not by the width of the window: the sidebar takes its part, and opens and closes. Copy `apps/web/components/admin/users-toolbar.tsx`.
- Tailwind v4 has no centered `container`, so `globals.css` defines it.
- Marketing: `flex min-h-svh flex-col` with `flex-1` on `<main>`. Vertical padding goes on each section, never on `<main>`.

## 5. Interactive states

- Every control has disabled, loading, error and `focus-visible` states. A disabled one says why in a tooltip when the reason is not evident.
- `globals.css` gives every enabled button its pointer cursor. Add `cursor-pointer` only to a `<Label>` over a hidden radio or checkbox.
- `cursor-default` together with `pointer-events-none` does nothing: an element that cannot be hovered never shows its cursor.

## 6. Dialogs and sheets

`AlertDialog` confirms something destructive, `Dialog` holds a focused form, `Sheet` shows a detail on the right, or on the left the navigation that a narrow screen hides. `Drawer`, for the bottom of a phone, is not installed. A dialog with a `useSubmitForm` form is a `FormDialog` (`apps/web/components/form-dialog.tsx`), which cannot close while it saves: copy `organizations/invite-dialog.tsx`. For a sheet, copy `admin/audit-log/detail-sheet.tsx`, both in `apps/web/components/`.

- No dialog inside a dialog: show one step at a time.
- Every `DialogContent` and `SheetContent` has a title and a description, `sr-only` when the screen already shows them. `globals.css` keeps every dialog inside the screen, with its own scroll.
- A destructive action says who or what it affects and what happens, and its button is disabled while it runs. Never `window.confirm()`. Its trigger on the page is muted.

## 7. What differs between server and browser

A component that reads the theme, the clock or browser state, or whose root differs between loading and loaded inside a streamed `Suspense`, must print the same on the server and in the first browser render. Show the skeleton or the neutral text until `useIsHydrated()` (`apps/web/lib/hooks/use-is-hydrated.ts`) says true. `HydrationBoundary` fills the cache but does not prevent the mismatch.

## 8. Forms

- One Zod schema for each form. When the server validates the same input, both use one schema from `packages/validators`.
- React Hook Form with `mode: "onTouched"`: the first error appears when the person leaves the field, and then it updates live. The exception is a form whose saved value can change while the person types: `useServerSyncedField` keeps what they typed. Copy `apps/web/components/account/profile-form.tsx`, or `apps/web/components/organizations/organization-name-form.tsx` for a single field.
- A form that checks a schema and sends once uses `useSubmitForm` (`apps/web/lib/forms/use-submit-form.ts`) with `SubmitForm` (`apps/web/components/submit-form.tsx`): one submit at a time, and `fieldOf` puts an error of the server on its field. `SubmitForm` keeps the focus on a press; without it, the error that appears on the press moves the link below, and the first click is lost. A new password always uses `NewPasswordFields`.
- `aria-required` on every required field: `globals.css` draws the asterisk from it.
- In a form with a Save button nothing is saved before Save, files included, and if the upload fails the other fields are not saved either. A single toggle without a Save button may save on change.
- Each upload is a new file, and the old one is removed only after the row points at the new one, so a failed save changes nothing. Copy `apps/web/components/avatar-uploader.tsx`. No screen uploads a private file yet: use `uploadFile` and `deleteFile` of `packages/storage/src/file.ts`.
- A value that arrives from the server never replaces what the person is typing.

Rich text uses `RichTextEditor` (`apps/web/components/rich-text-editor.tsx`), which loads the editor only where it is used. The editor and `sanitizeLegalPageHtml()` read one list of formats, `apps/web/lib/rich-text/formats.ts`, so nothing the person sees is lost on save. Save the HTML through that function and show it with `HtmlRenderer`. It cleans without a DOM: a sanitizer that needs `jsdom` works locally and answers 500 on Vercel.

A form whose text takes effort to write renders `UnsavedChangesGuard` (`apps/web/components/unsaved-changes-guard.tsx`), which asks before a link, the back button or a reload loses it. Render it where the text lives, and name in `keepsChangesAt` the pages that keep it, as `legal-drafts-provider.tsx` does, or it asks when nothing is lost.

**Where an error goes**, first that fits: the field it is about; an Alert inside the form or dialog, which stays open; a toast, when the action has no form; `LoadedContent` around the content of a query. It shows `ErrorState` when the first load fails; when a refresh fails it keeps the content and adds a notice with "Try again". Inside `AppFrame` a lost connection is said once, in the page header (`ConnectionNotice`), and the reads try again by themselves; a dialog that covers that header shows the notice in its own. Keep dialogs and filters outside it. The text always comes from `errorText()` ([observability-logging.md](observability-logging.md), section 4).

## 9. Tables

- `DataTable` with `DataTablePagination` for pages, 10 rows by default. It never sorts, filters or pages by itself: the RPC does. Pass `isPlaceholderData` as `isShowingPreviousRows`: the rows of the previous search cannot be used while the new ones load. A table that only grows, such as a log, is read by cursor with `useCursorPages` and passes `shownByCursor` to the same `DataTablePagination`, so every table has the same controls. Sheets and dialogs live outside the table.
- Copy `admin-users-table.tsx` for pages and `audit-log/paged-rows.tsx` for a cursor, both in `apps/web/components/admin/`. For a list inside an organization, copy `apps/web/app/(app)/portal/o/[organizationId]/organization/page.tsx`.
- Every table with pages has search. A new search goes back to the first page. How to escape it: [database.md](database.md). Debounce and minimum length: [data-fetching.md](data-fetching.md).
- One to three filters go inline. With more, move the rest to a sheet. No divider between the filters and the table: the space and the header of the table already separate them.
- Never print "Loading results". While a new search loads, the rows on screen stay as they are but cannot be used; after 300 ms `ResultsTable` changes them for skeleton rows. Before that, a skeleton only flickers. The text exists only for screen readers.
- Pass `emptyStates` with both texts: `empty`, when there is nothing yet, with the icon of the object and what will appear there. The button that creates the first one is already above the table, so do not repeat it; `filtered`, when nothing matches, which offers "Clear filters". Outside a table, use `EmptyState` (`apps/web/components/empty-state.tsx`). A bare sentence does not say what to do next.
- A row that opens something does it through `RowButton` (`apps/web/components/row-button.tsx`) around the name, which covers the row. Never an `onClick` on `<tr>`: the keyboard and a screen reader cannot reach it. Any other control or tooltip of the row needs `relative z-10`.
- Admin tables use `TableWithOverflowHint`, which tells the person that there is more to the side. Hide a scrollbar (`no-scrollbar`) only in navigation, never on data.

## 10. Admin

- Badges come from `getRoleBadgeVariant` and `getStatusBadgeVariant` (`apps/web/lib/admin/utils.ts`). Audit actions are always `secondary`.
- Tabs of settings are routes (`/admin/settings/legal`): a `[[...tab]]` page and `apps/web/components/route-tabs.tsx`, never `?tab=` or `useState`, so each tab has its own link, title and breadcrumb. Tabs nested inside one of them use a query parameter, as `legal-tab.tsx` does.
- Never import `logAudit` in a Client Component. Who writes the row: [backend-layers.md](backend-layers.md#mutation-routing-and-audit).

## 11. Navigation

- Pages that exist in both areas (`/admin/account`, `/portal/account`) render one shared component, and `apps/web/lib/hooks/use-nav-state.ts` resolves their links: the area the person is in wins. The menu of an app admin links to the portal too, because an admin can belong to organizations.
- Never redirect between areas with `permanent: true`: browsers keep it for good, and the route may need a page later.
- A link of the sidebar loads its page when the pointer or the focus reaches it. A click before the page is ready shows `loading.tsx`, and React then holds that skeleton for at least 300 ms, even when the server answers sooner. Do not load every page at once: the database refuses more than 8 calls of one person at the same time.
- Breadcrumbs leave out the area root, because the person did not choose it.
- On a phone, close the sidebar on navigation with `useSidebar().setOpenMobile(false)`.
- A menu inside the sidebar is a `SidebarDropdown` (`apps/web/components/sidebar-dropdown.tsx`) that gets `onMenuOpenChange` of `useSidebarPeek`: with a plain `DropdownMenu`, the rail closes under the open menu.
- A `TabsList` that can overflow is aligned to the start, as in `route-tabs.tsx`. Centered, the first tab is out of reach on a narrow screen.
- State in the URL uses nuqs with `history: "replace"` and kebab-case names, and `shallow: false` when the server reads it. Never put a token, a session id or personal data there.

## 12. Accessibility

WCAG 2.2 AA. What lint does not check:

- Contrast of 4.5:1 for text, 3:1 for large text and controls.
- Everything works with the keyboard, and the link to skip to the content is the first stop.
- A status is never only a color: add text or an icon.
- Every input has a label.
- Every target measures at least 24px, and 44px on a touch screen, except a link inside a sentence. `globals.css` sets the 44px once for the controls of `components/ui/`, by `pointer: coarse`: a call site never adds a size for touch, or the same control differs between screens. A target that is not one of those controls adds `pointer-coarse:min-h-11` itself.

## 13. Page metadata

- Every page exports `title`; the tab adds the app name by itself. The home page takes both texts from the root layout. A public page that search engines index also exports `description`. Do not export `openGraph`: it replaces the inherited one, and the page loses its share image.
- Keep the title under 60 characters and the description under 160, or search results cut them. The title says the same as the `<h1>`.
- Auth pages inherit `robots: { index: false }` from their layout. A page that only redirects sets its own `robots`.

## 14. Marketing images

Give `preload` and `sizes` only to the image that is the largest element of the first screen: without `preload` it loads late on a phone. A preloaded logo competes with it. `priority` is the deprecated name.

## 15. Small traps

- **Dates:** use `formatDate*` from `@repo/utils` with the zone of `useViewerTimeZone()`, or `LocalDateTime` and `RelativeTime` from `apps/web/components/viewer-time.tsx`. They print UTC until the page hydrates, so server and browser agree. Lint rejects `toLocaleDateString`.
- **Logos** that follow the theme are inline SVG with `fill="currentColor"`. Decorative ones have `aria-hidden`.
- **Toasts** appear at the top right, because the bottom belongs to phone navigation, and below the page header, because a toast that covers Save blocks the next save. Give `toast.error()` a fixed `id` when it can fire many times in a row.
- **`browser-image-compression` hangs on SVG**, and its web worker hangs inside a Radix dialog. `packages/storage` avoids both.
- **Truncated text in a flex row** needs `min-w-0` on its flex parent, or the column grows instead of cutting the text.
- **A skeleton takes the prop that chooses the real content** (the active tab, the step). Otherwise every state flashes the shape of the first one.
- **`<legend>` ignores `gap`** inside a flex or grid `<fieldset>`: use a `<div role="group">` with `aria-labelledby`.
