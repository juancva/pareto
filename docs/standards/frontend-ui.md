# Frontend UI

## Where a component comes from

Do not change `style` in `apps/web/components.json` on its own: new components would import other primitives than the installed ones.

Do not install the auth components of Supabase UI: they bring their own browser client, which handles cookies a second way next to `proxy.ts`.

## Layout

- In the app only `#main-content` scrolls: scroll it, not the window.
- A toolbar wraps with container queries (`@container`), not viewport breakpoints: the sidebar changes its width. Copy `apps/web/components/admin/users-toolbar.tsx`.
- `PageShell` centers every page beside the sidebar at the same 1280px. Tables fill it; forms stop at `max-w-2xl`.

## Tables

Below 672px of its own container a `DataTable` is a list, never a sideways scroll: the first column carries in `ListDetails` what a person needs to choose a row, and `meta.showsFrom` leaves the rest for the table. The row opens everything with `RowButton` or a link, never `onClick` on a `<tr>`.

## Loading and empty

- Nothing new shows for 300ms, then a skeleton with the shape of that screen: `LateSkeleton`. "Loading" is text only for screen readers.
- An `EmptyState` without data offers the action that adds the first record.

## Interactive states

A disabled control says why in a tooltip when the reason is not evident.

## Dialogs and sheets

A form is a `FormDialog`, which fills a phone and cannot close while it saves. A yes or no is a small `ConfirmDialog`. A record to read is a `Sheet`.

- No dialog inside a dialog: show one step at a time.
- A destructive action says who or what it affects and what happens, in an `AlertDialog`, never `window.confirm()`.

## What differs between server and browser

A component that reads the theme, the clock or browser state prints neutral content until `useIsHydrated()` is true. `HydrationBoundary` does not prevent the mismatch.

## Forms

- A form that sends once uses `useSubmitForm` with `SubmitForm`; a new password uses `NewPasswordFields`.
- Mark a required field with `aria-required`; `globals.css` draws the asterisk.
- In a form with a Save button nothing is saved before Save, files included, and if the upload fails the other fields are not saved either. A single toggle without a Save button may save on change.
- Upload a new file each time and remove the old one only after the row points at the new one. Copy `apps/web/components/avatar-uploader.tsx`.
- A value that arrives from the server never replaces what the person is typing: `useServerSyncedField`.

Do not use a sanitizer that needs `jsdom`: it works locally and answers 500 on Vercel.

A form whose text takes effort to write renders `UnsavedChangesGuard`.

An error goes to its field; else an Alert in the form or dialog, which stays open; else a toast; a failed query uses `LoadedContent`, with dialogs and filters outside it.

## Admin

Tabs of settings are routes, with `route-tabs.tsx`; only tabs nested inside one use a query parameter.

## Navigation

- Never redirect between areas with `permanent: true`: browsers keep it for good, and the route may need a page later.
- A `TabsList` that can overflow is `justify-start`: centered, its first tab is out of reach.
- URL state uses nuqs, with `shallow: false` when the server reads it. Never put a token, a session id or personal data there.
- No test notices a state that is missing in `apps/web/lib/dev-toolbar/screens.ts`: add one that has an address.

## Accessibility

WCAG 2.2 AA.

A shortcut lives in `lib/shortcuts.ts` and never reaches the app from an editor or while a dialog, menu or list is open.

`globals.css` gives the shared controls 44px on touch, so never size them for it at a call site. A custom target adds `pointer-coarse:min-h-11`.

## Page metadata

A page exports `title`, and `description` when search engines index it. Never export `openGraph`: it replaces the inherited one and the share image is lost.
