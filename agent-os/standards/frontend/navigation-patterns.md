# Navigation Patterns

When to use sidebar sub-items vs Tabs vs secondary sidebar vs dialog for section navigation. Covers decision criteria, mobile UX, URL routing, and reference implementations.

## Core Principle

Choose navigation pattern based on four factors: hierarchy depth (flat vs nested), section count, mobile tap cost, and content type (static sections vs data-driven lists). No single pattern fits all cases.

## Decision Matrix

| Situation                                                      | Pattern                               | Why                                                                                 |
| -------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------- |
| Global app sections (5-10 top-level pages)                     | Sidebar item (flat, no sub-items)     | One tap to reach any page. Sidebar stays clean.                                     |
| Section-level navigation within one page (2-8 static sections) | Tabs inside the page                  | 1-tap switching. Keeps parent as single sidebar item. Scales to ~8 before overflow. |
| Data-driven hierarchical lists (Projects > A, B, C)            | Sidebar sub-items (collapsible)       | Items are dynamic records with their own URLs. List grows as users create content.  |
| Deep settings with 10+ categories                              | Secondary sidebar inside content area | Persistent nav for many categories. Avoids polluting global sidebar.                |
| Infrequent one-off configuration, preferences overlay          | Dialog with internal sidebar          | Does not need a URL. Opens and closes without page transition.                      |

## Global app sidebar: dismiss mobile sheet on in-sidebar navigation

When the global sidebar uses a **Sheet (or drawer) on small viewports** (for example shadcn/ui `Sidebar` + `SidebarProvider` with `openMobile`), the overlay blocks the page. **Every primary navigation action inside that shell** (sidebar `Link`s, logo home link, user menu items that navigate away) should **close the mobile sheet** after the user selects a destination.

**Why:** The user opened the menu to pick a route; keeping the sheet open hides the new page and breaks the same mental model as closing a mobile nav drawer (Linear, Gmail, typical dashboard patterns).

**Implementation (shadcn Sidebar):** On each `Link` (or navigation handler) inside the mobile sidebar tree, call `useSidebar().setOpenMobile(false)`. That state only drives the mobile `Sheet`; on desktop it does not collapse the persistent rail, so the same handler is safe for both breakpoints.

**Do not:** Require collapsing or hiding the **desktop** sidebar on every nav click. Desktop is persistent navigation, not a full-screen overlay.

**Consistency:** Apply the same dismiss rule to all route-changing controls rendered inside the mobile sidebar (main nav, admin section, footer user menu links), so behavior is predictable app-wide.

## Pattern 1: Sidebar + Tabs (Settings Pages)

Sidebar provides global context ("you are in Account"). Tabs provide section-level navigation within that page (Profile, Security, Sessions).

```
Sidebar:        [ Dashboard | Account* | Admin ]
Content area:   [ Profile* | Security | Sessions | Danger Zone ]
                  <form fields for active tab>
```

### When to use

- Page has 2-8 named sections that are static (not user-generated)
- Sections share a common context (all part of "Account" or "Project Settings")
- Mobile users need fast switching (1 tap to change section)
- Each section has moderate content (a form, a table, a list)

### When NOT to use

- Sections are data-driven records (use sidebar sub-items instead)
- Only 1 section exists (no navigation needed)
- 10+ sections (tabs overflow; consider secondary sidebar)
- Sections need independent URL sharing (tabs default to client state; add `?tab=` if needed)

### URL routing

| Approach               | When                                                         | Example                                     |
| ---------------------- | ------------------------------------------------------------ | ------------------------------------------- |
| Client state (default) | Tabs are a view switch, deep-linking not required            | `useState` controls active tab              |
| Query parameter        | Deep-linking needed but sections share data context          | `/admin/settings?tab=general`               |
| Route segments         | Deep-link + breadcrumb context per tab; bare route redirects to default | `/admin/account/profile` (Next.js `[[...tab]]`) |

Prefer client state by default. Upgrade to query params when deep-linking is required but sections share data and breadcrumb context is not needed. Upgrade to route segments when deep-link AND breadcrumb-per-tab are both required.

**Note: `/admin/settings` uses `?tab=` (follow-up migration).** Inconsistency between Account (route segments) and Settings (query param) is known and tracked in ADR-0117. `/admin/settings` migration is deferred; do not use it as the reference pattern for new settings pages.

For URL search param state management (nuqs, filters, pagination), see `url-state-management` standard.

### Mobile behavior

- Tabs render as horizontal scrollable strip (1 tap to switch)
- Global sidebar collapses to hamburger/sheet
- Total taps to reach any section: 2 (hamburger + tab)

**Implementation (Tailwind + shadcn Tabs):** the tab list must not rely on `w-fit` alone on narrow viewports. Combine:

- **Root:** `className="min-w-0 w-full"` on `<Tabs>` (or equivalent) so the tabs subtree can shrink inside flex layouts (`SidebarInset`, `PageShell`).
- **List:** `className="max-w-full justify-start overflow-x-auto overflow-y-hidden no-scrollbar"` on `<TabsList>`. **`justify-start` is required:** the default `justify-center` on shadcn `TabsList` centers the tab row when it overflows, which hides the first tab off the left and breaks scroll UX. **`overflow-x-auto`** keeps extra label width inside the list instead of expanding the page. **`no-scrollbar`** hides the native bar (shadcn utility); scroll still works with wheel, trackpad, and touch. **`overflow-y-hidden`** avoids a stray vertical scrollbar on the strip.
- **Triggers:** pass `className="flex-none"` on each `<TabsTrigger>` when the list scrolls; the default `flex-1` makes triggers share width and works against a content-sized scroll strip. Keep one row (`whitespace-nowrap` is default; do not wrap triggers to two lines).
- Optional: horizontal padding on `TabsList` so the first/last trigger is not flush against the edge when scrolled (a11y / focus ring).

Full Pareto list and snippets: `responsive-design-patterns` → **Horizontal overflow prevention**. Scrollbar policy (A/B/C): `scrollbar-overflow-patterns`.

## Pattern 2: Sidebar Sub-Items (Data-Driven Hierarchy)

Collapsible groups in the global sidebar where child items are dynamic records.

```
Sidebar:
  Dashboard
  v Projects
    Project Alpha
    Project Beta
    Project Gamma
  Admin
```

### When to use

- Items are dynamic (users create, rename, delete them)
- Each item is a navigable entity with its own URL (`/projects/alpha`)
- The list grows over time
- Parent-child relationship is meaningful (Projects contains specific projects)

### When NOT to use

- Items are static configuration sections (Profile, Security). Use Tabs instead.
- Fewer than 3 child items (flat sidebar items are simpler)
- The list can grow beyond 20 items (sidebar becomes scrollable; consider a dedicated list page)

### Mobile behavior

- Sub-items hidden behind collapsible group
- Total taps to reach a sub-item: 3 (hamburger + expand group + select item)
- Significantly worse than Tabs for frequent access

## Pattern 3: Secondary Sidebar

A dedicated sidebar inside the content area, independent from the global app sidebar. The global sidebar navigates to the settings page; the secondary sidebar navigates within it.

```
[Global Sidebar] [Secondary Sidebar] [Content Area]
  Dashboard        General              <active section>
  Settings*        Profile
  Admin            Security
                   Notifications
                   Billing
                   API Keys
                   Integrations
                   Appearance
                   Accessibility
```

### When to use

- 10+ categories that need persistent visible navigation
- Categories are grouped (General, Security, Billing, Developer)
- Desktop-primary audience (secondary sidebar consumes horizontal space)
- Deep-linking to every category is required

### When NOT to use

- Fewer than 8 categories (Tabs are simpler and mobile-friendlier)
- Mobile-first product (secondary sidebar requires Sheet/bottom-nav fallback)
- The page is not settings-like (secondary sidebar feels heavy for content pages)

### Mobile behavior

- Secondary sidebar collapses to horizontal tabs, breadcrumb nav, or Sheet
- Total taps: 3 (hamburger + navigate to settings + open sheet/select category)
- Requires explicit mobile fallback design

### Reference implementations

- GitHub repository settings, user settings
- Stripe dashboard settings
- AWS Console service pages

## Pattern 4: Dialog with Internal Navigation

Settings or configuration opens as a modal overlay with its own sidebar navigation inside.

### When to use

- Settings are infrequent (not a daily destination)
- No need for URL routing (dialog state is ephemeral)
- The overlay pattern fits the app's interaction model (Slack, Discord, Notion)

### When NOT to use

- Users access settings frequently (dialog open/close friction adds up)
- Deep-linking is required (dialogs are not URL-addressable by default)
- Content is heavy (long forms, data tables do not fit well in dialogs)

### Reference implementations

- Slack: Preferences dialog
- Discord: User Settings dialog
- Notion: Settings and Members dialog
- shadcn/ui: sidebar-13 block (SettingsDialog)

## Pattern 5: Area-relative routes (admin/portal twins)

A self-route that exists under two area roots (`/admin/account` + `/portal/account`) so the user reaches it without leaving their current shell. Both roots render ONE shared component; only `metadata` differs (mirror the Dashboard exemplar: `app/(app)/{admin,portal}/dashboard/page.tsx`, both rendering `<DashboardHome />`).

### When to use

- The app has two area shells (admin, portal) with distinct sidebars
- A destination is the SAME content from either area (your profile, your settings) but must not yank the user out of their current shell

### When NOT to use

- The content genuinely differs per area (real twins, not a shared component)
- The route is a cross-area SWITCHER ("go to Admin", "go to Portal"): those stay static, not area-relative

### The single resolver

One reader hook owns the admin-vs-portal decision and exposes resolved URLs; every nav surface (sidebar, user menus) consumes them. Never re-derive the area inline in a component.

```ts
// useNavState(role) — the one resolver (apps/web/lib/hooks/use-nav-state.ts)
const inAdminArea = isOnAdmin || (!isOnPortal && role === "admin");
return {
  // The resolver appends the default sub-tab so the link lands on the tab route directly (ADR-0117).
  accountUrl: inAdminArea
    ? `${ADMIN_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`
    : `${PORTAL_ROUTES.account}/${DEFAULT_ACCOUNT_TAB}`,
  dashboardUrl: inAdminArea ? ADMIN_ROUTES.dashboard : PORTAL_ROUTES.dashboard,
};
```

- **Resolution rule:** current area wins; on a neutral page (marketing, legal) with no current area, fall back to the user's HOME area by role (admin to admin, everyone else to portal).
- **Switcher links stay static:** "Admin Portal" / "Portal" are deliberate cross-area jumps, not the resolved URL. Only the self-route (Account, Dashboard) is area-relative.
- **Security is inherited, not re-implemented:** the admin twin sits under the admin layout, so its server-side `requireRole("admin")` gate protects `/admin/account` for free. The resolver also never emits the admin twin for a non-admin, so the hidden link and the real gate agree.

## Pattern 6: Shared user-menu content + per-surface shell

Three nav surfaces share one content hook and one dropdown renderer. Each surface owns only
its trigger and outer wrapper; the item list and separator rules live in the hook.

### Surfaces and their shells

| Surface | File | Trigger | Wrapper |
| ------- | ---- | ------- | ------- |
| Sidebar footer | `components/nav-user.tsx` (NavUser, in AppSidebar) | SidebarMenuButton | DropdownMenu (Radix) |
| Header | `components/auth/nav-user-menu.tsx` (NavUserMenu, in SiteHeader) | `<button>` with avatar + chevron | DropdownMenu (Radix) |
| Mobile sheet | `components/auth/nav-user-mobile.tsx` (NavUserMobile, in Navbar2) | Accordion trigger | Accordion (no DropdownMenu) |

### SSoT

- **Data:** `useNavMenuItems(role)` — `lib/hooks/use-nav-menu-items.ts`
- **Dropdown renderer:** `NavUserDropdownItems` — `components/auth/nav-user-dropdown-items.tsx`
  (sidebar + header only; mobile maps sections directly via NavLink)

### 2-section rule = 2 dividers

`useNavMenuItems` always returns exactly 2 sections:
- `[0] navigation`: switchers (Admin Portal / Portal, role+route-dependent) + Account (always)
- `[1] session`: [Log out] (always, `danger: true`)

This produces exactly 2 dividers on every surface:
1. Hard-coded `<DropdownMenuSeparator>` after the profile label in each surface shell
2. `NavUserDropdownItems` renders `<DropdownMenuSeparator>` before `section[1]`

No route container is needed: this is a content module, not a route.

### When to use

- Adding or removing user-menu items: edit `useNavMenuItems` only
- Adding a new nav surface: implement trigger + wrapper, call `useNavMenuItems`, pass sections to `NavUserDropdownItems` (or render directly if not a DropdownMenu surface)
- Changing separator layout: adjust the 2-section structure in `useNavMenuItems`

## Breadcrumb trail policy

The header breadcrumb shows the user's location **within** the current area, NOT the area
itself. The area root segment (`portal`, `admin`) is OMITTED from the trail.

```
/admin/account            -> Account
/admin/dashboard          -> Dashboard
/portal/account           -> Account
/admin/users/123/sessions -> Users > 123 > Sessions   (deep paths keep the trail)
```

### Why omit the area root

- The sidebar shell already tells the user which area they are in. A leading `Admin` /
  `Portal` crumb duplicates that signal.
- On the area dashboard, a clickable `Admin` crumb would link to the dashboard the user is
  already on (a self-link). Omitting it removes that dead affordance.
- Breadcrumbs earn their place at depth 3+, where an intermediate ancestor exists that the
  sidebar does not expose. At depth 1-2 the trail is just the current page name.

### Implementation

`buildCrumbs(pathname)` (`apps/web/lib/navigation/breadcrumbs.ts`) drops the first segment
when it is `portal` or `admin`, then maps the rest to `{ label, href }`. The last crumb
renders as `<BreadcrumbPage>` (non-clickable, `aria-current="page"`); earlier crumbs are
links. `<AppBreadcrumbs>` returns `null` for an empty trail, so depth-1 area roots
(`/admin`, which redirects anyway) render nothing.

### Forking

A flat app that wants the full trail (including the area) removes the area-root skip in
`buildCrumbs`. The decision and its trade-offs: `docs/decisions/0116-breadcrumb-omits-area-root.md`.

## Reference Apps

| App      | Settings pattern  | Section count  | Why that choice                                |
| -------- | ----------------- | -------------- | ---------------------------------------------- |
| Vercel   | Tabs              | ~6             | Few sections, same URL context, clean mobile   |
| GitHub   | Secondary sidebar | 15+            | Many categories, desktop-primary audience      |
| Linear   | Sidebar sub-items | ~8             | Settings as sub-tree, power-user audience      |
| Stripe   | Secondary sidebar | 12+            | Deep settings, grouped categories              |
| Notion   | Dialog            | ~6             | Infrequent access, overlay interaction model   |
| Supabase | Sidebar + Tabs    | ~8 per project | Sidebar for projects, Tabs within each section |
| Figma    | Dialog            | ~5             | Quick preferences, overlay model               |

## Mobile UX Comparison

| Pattern           | Taps to reach section            | Reachability | Best for                      |
| ----------------- | -------------------------------- | ------------ | ----------------------------- |
| Tabs              | 2 (hamburger + tab)              | Excellent    | Frequent access, 2-8 sections |
| Sub-items         | 3 (hamburger + expand + item)    | Good         | Data-driven lists             |
| Secondary sidebar | 3 (hamburger + navigate + sheet) | Moderate     | 10+ categories, desktop-first |
| Dialog            | 2 (trigger + section)            | Good         | Infrequent access             |

## Rules

- Mobile global sidebar (Sheet): dismiss the sheet on in-sidebar navigation (`setOpenMobile(false)` or equivalent); see **Global app sidebar: dismiss mobile sheet on in-sidebar navigation**
- Sidebar sub-items are for data-driven lists only, never for static settings sections
- Settings pages with 2-8 sections use Tabs (not sub-items, not secondary sidebar)
- Default Tab URL behavior: client state. Add `?tab=` only if deep-linking is a stated product requirement
- Mobile priority: prefer Tabs (2-tap) over sub-items (3-tap) for settings navigation
- Secondary sidebar only when section count exceeds 8-10 categories
- Dialog navigation only when the content is infrequent and does not need URL routing
- When in doubt between Tabs and sub-items, ask: "Are these items data records or configuration sections?" Records = sub-items. Sections = Tabs.
- Secondary (nested) tabs within a tab panel: use `variant="line"` on `TabsList` with `flex-none` + `data-active:border-transparent data-active:bg-transparent` on each trigger. See `content-area-layout.md` Section 2 "Secondary tabs" for full implementation.
- **Route references in code:** do not scatter inline URL string literals (`router.push("/admin/users")`) across components. Use Next.js typed routes (`experimental.typedRoutes` / built-in `Route` typing) and/or a single `routes.ts` of typed helpers, so a renamed route is one edit + a compile error at every caller, not a silent dead link. One reader, one writer for URLs. (NQU `maintainable-navigation`.)
- **Area-relative self-routes:** a destination shared by two area shells (admin/portal) uses twin routes sharing one component + a single resolver (the nav-state reader) that returns the URL for the user's current area, falling back to their home area by role on neutral pages. Cross-area switcher links stay static. See **Pattern 5**.
- **Breadcrumb omits the area root:** the header breadcrumb shows location within the area, not the area itself; `buildCrumbs` drops the leading `portal`/`admin` segment. `/admin/account` -> `Account`. See **Breadcrumb trail policy**.
- See also: `modal-sheet-drawer-patterns` for overlay navigation decisions
- See also: `responsive-design-patterns` for mobile sidebar collapse behavior
- See also: `state-management` for URL-as-state patterns with `useSearchParams`
- **Shared user-menu content:** items and separator rules live in `useNavMenuItems` (lib/hooks/use-nav-menu-items.ts); surfaces only own their trigger and wrapper. See **Pattern 6**.
