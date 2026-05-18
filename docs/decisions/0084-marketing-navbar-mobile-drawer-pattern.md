---
ID: ADR-0084
TITLE: Marketing Navbar Mobile Drawer Pattern
AI_CONTEXT: Load when modifying navbar2.tsx mobile Sheet, nav-user-mobile.tsx, or choosing between vaul Drawer and shadcn Sheet for marketing navbar mobile menus
DEPENDENCIES:
  - decisions/0070-sticky-marketing-navbar.md
  - decisions/0053-overlay-pattern.md
---

# 0084. Marketing Navbar Mobile Drawer Pattern

**Date:** 2026-05-08
**Status:** accepted

## Context and Problem Statement

The Pareto marketing navbar (`navbar2.tsx`, exported as `Navbar`) uses a mobile menu (Sheet) for viewport widths below `lg:` (1024px). The authenticated state renders `NavUserMobile` (user avatar + name + account/app links) inside that Sheet. Three UX problems were identified:

1. **Visual two-language problem:** marketing nav links (plain text, no icons) and user nav links (icons + hover states) lived side-by-side with no clear hierarchy or separation.
2. **Dead space:** when authenticated and the user has no admin/portal-switch link, the auth section floated in the middle of the Sheet with whitespace below.
3. **No sticky footer:** the auth section (Log out, Account) did not anchor to the bottom of the Sheet regardless of menu content length.

Additionally, vaul `Drawer` (bottom-anchored, content-fit height) was evaluated as a replacement for the right-side `Sheet`.

## Considered Options

**A. Switch to vaul Drawer (bottom, content-fit)**
- Pros: native-feeling on mobile, content-fit height (no dead space), swipe-to-dismiss, works with both authenticated and unauthenticated states.
- Cons: mismatches Pareto's sidebar drawer pattern (right Sheet); introduces a third overlay primitive (Dialog + Sheet + Drawer) for a project already standardizing on two. The Drawer's bottom-anchored position requires the user to look away from the top of the page where they invoked the trigger. Vaul's API differs from shadcn Sheet and creates inconsistency in `SheetContent` wrappers.

**B. Fix the Sheet with sticky-footer + structural unification (chosen)**
- Pros: no new dependency, consistent with the existing overlay strategy (ADR-0053), single component edit.
- Cons: requires explicit `flex flex-col` + `mt-auto` structural discipline; future content additions must respect the sticky-footer contract.

## Decision Outcome

**Chosen: Option B.** The Sheet stays; structural patterns fix the UX problems.

### Implementation (active in codebase as of 2026-05-08)

#### navbar2.tsx — SheetContent sticky-footer structure

```tsx
<SheetContent className="flex flex-col overflow-y-auto">
  <SheetHeader>...</SheetHeader>
  <div className="flex flex-1 flex-col gap-4 p-4">
    {/* nav links or Accordion */}

    <div className="mt-auto flex flex-col gap-3">
      {/* auth section always anchors to bottom */}
      <Separator />
      <Button asChild variant="outline" className="min-h-11">
        <Link href={auth.login.url}>{auth.login.title}</Link>
      </Button>
      <Button asChild className="min-h-11">
        <Link href={auth.signup.url}>{auth.signup.title}</Link>
      </Button>
    </div>
  </div>
</SheetContent>
```

Key: `flex flex-col` on `SheetContent` + `flex flex-1 flex-col` on inner div + `mt-auto` on the auth footer section. `overflow-y-auto` allows scrolling the menu when content overflows, but the auth section sticks to the bottom in the non-overflow case.

#### nav-user-mobile.tsx — Accordion-collapsible user info

The authenticated mobile user section uses an Accordion to collapse/expand account-level links (Account, Log out) under the user's avatar+name row. App-level links (Admin Portal, Portal Dashboard) render OUTSIDE the Accordion at the top for fast access.

```tsx
{/* App-level links OUTSIDE accordion — always visible, one tap */}
{(showAdminLink || showPortalLink) && (
  <>
    <nav aria-label="Main Navigation" className="flex flex-col gap-1">
      {showAdminLink && <NavLink href={ADMIN_ROUTES.users} icon={ShieldIcon}>Admin Portal</NavLink>}
      {showPortalLink && <NavLink href={PORTAL_ROUTES.dashboard} icon={LayoutDashboardIcon}>Portal</NavLink>}
    </nav>
    <Separator />
  </>
)}

{/* User info + account links as collapsible Accordion */}
<Accordion type="single" collapsible className="w-full">
  <AccordionItem value="user-menu" className="border-b-0">
    <AccordionTrigger className="hover:bg-muted min-h-11 items-center rounded-md px-2 py-2 hover:no-underline">
      <div className="flex items-center gap-3 text-left">
        <UserAvatar ... />
        <div className="grid min-w-0 flex-1 leading-tight">
          <span className="truncate text-sm font-medium">{displayName}</span>
          <span className="text-muted-foreground truncate text-xs">{user.email}</span>
        </div>
      </div>
    </AccordionTrigger>
    <AccordionContent className="pb-2 pt-0 [&_a]:no-underline">
      <nav aria-label="Account" className="flex flex-col gap-1 mt-1">
        <NavLink href={ACCOUNT_ROUTE} icon={UserIcon}>Account</NavLink>
        <NavLink
          href={AUTH_ROUTES.logout}
          icon={LogOutIcon}
          className="text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10 [&>svg]:text-destructive"
        >
          Log out
        </NavLink>
      </nav>
    </AccordionContent>
  </AccordionItem>
</Accordion>
```

#### NavLink shared item class (nav-user-mobile.tsx)

```ts
const itemClass =
  "flex min-h-11 items-center gap-3 rounded-md px-2 text-sm font-medium hover:bg-muted focus-visible:bg-muted focus-visible:outline-none [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground";
```

`min-h-11` (44px) satisfies WCAG 2.5.8 touch target minimum.

#### Destructive treatment for Log out

Log out link always uses: `text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10 [&>svg]:text-destructive`. This applies consistently in both the mobile drawer (`nav-user-mobile.tsx`) and the desktop dropdown (wherever `NavUserMenu` renders it).

### Consequences

- vaul is NOT a dependency of the marketing navbar. If vaul is needed elsewhere (e.g., app Shell), import it then.
- Any future change to `navbar2.tsx` mobile Sheet content must preserve the `flex flex-1 flex-col` + `mt-auto` contract or the sticky footer breaks.
- `nav-user-mobile.tsx` Accordion pattern is additive: new account-level links go inside AccordionContent; new app-level links (e.g., Billing, Org settings) go in the outer `nav` above the Accordion.
- The `Separator` between app-level links and the Accordion only renders when `showAdminLink || showPortalLink` is true. For users with no app-switch link (e.g., regular user already on Portal), the Accordion renders alone with no separator.
