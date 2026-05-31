---
ID: ADR-0116
TITLE: Breadcrumb Omits the Area Root (Admin/Portal)
AI_CONTEXT: Load when working on buildCrumbs, AppBreadcrumbs, the header breadcrumb, or adding a new route under (app). Records why the breadcrumb drops the portal/admin root crumb and shows location within the area instead.
DEPENDENCIES:
  - docs/decisions/0115-area-relative-navigation.md
  - docs/decisions/0086-account-page-standalone-layout.md
TECH: [nextjs]
---

# 0116. Breadcrumb Omits the Area Root (Admin/Portal)

**Date:** 2026-05-31
**Status:** accepted
**Supersedes (in part):** ADR-0115 Decision Outcome item 4 (root crumb links to area dashboard) and Lesson 2 (React key collision).

## Context and Problem Statement

After ADR-0115 shipped area-relative navigation, the header breadcrumb on `/admin/account`
read `Admin > Account`. Three signals already told the user where they were: the active
sidebar item, the breadcrumb, and the `PageShell` H1 ("Account"). The `Admin` crumb
duplicated the sidebar, and the leaf `Account` duplicated the H1.

Worse, on the area dashboard (`/admin/dashboard`) `buildCrumbs` produced two crumbs that
both pointed to `/admin/dashboard`: the root `Admin` crumb (resolved to the area dashboard)
and the leaf `Dashboard` crumb. The clickable `Admin` crumb was a self-link. ADR-0115's
Lesson 2 (key breadcrumb items by position to avoid a React key collision) was a symptom of
this: the two crumbs collided because they shared an href.

## Considered Options

- **Omit the area-root crumb; show the within-area trail (chosen):** `buildCrumbs` drops the
  leading `portal`/`admin` segment. `/admin/account` -> `Account`; `/admin/users/123/sessions`
  -> `Users > 123 > Sessions`. The area is conveyed by the sidebar shell, not repeated.

- **Keep the full trail (`Admin > Account`):** the conventional ARIA breadcrumb (GitHub,
  Linear, Vercel show leaf + page title). Rejected: in a 2-level app with a persistent
  sidebar, the area crumb is pure redundancy and the dashboard self-link is a real defect.

- **Show only the area (`Admin`):** the literal first instinct. Rejected: at depth 2 it
  leaves a single non-clickable chip that is not a trail, and it drops the more useful leaf.

- **Hide the breadcrumb entirely at depth <= 2:** consistent with ADR-0086 (standalone
  header shows no breadcrumbs). Rejected as the default: it discards the leaf, which is the
  one part that names the current sub-page; omitting just the area is the smaller, sharper cut.

## Decision Outcome

**Chosen:** omit the area-root crumb; render the within-area trail.

`buildCrumbs(pathname)` (`apps/web/lib/navigation/breadcrumbs.ts`) skips the first segment
when it is `portal` or `admin`, then maps the remaining segments to `{ label, href }`. The
area-href special case (root crumb -> area dashboard) and the `PORTAL_ROUTES`/`ADMIN_ROUTES`
import it required are removed, along with the now-unused `portal`/`admin` label entries.
`<AppBreadcrumbs>` is unchanged: it already renders the last crumb as `<BreadcrumbPage>` and
returns `null` for an empty trail.

### Consequences

- `/admin/account` and `/portal/account` show `Account`; `/admin/dashboard` shows `Dashboard`.
- The dashboard self-link is gone. The position-keying from ADR-0115 Lesson 2 is no longer
  load-bearing (kept; it is harmless and decouples keys from href values).
- Forward-compatible: when Account tabs become sub-routes (`/admin/account/profile`), the
  breadcrumb shows `Account > Profile` with no further change.
- The leaf crumb mirrors the `PageShell` H1 at depth 2 (both say "Account"). Accepted: the
  header-bar crumb gives context when the page is scrolled; it is not removed.
- A flat fork that wants the area in the trail removes the skip in `buildCrumbs` (one line).

## Implementing standard

`agent-os/standards/frontend/navigation-patterns.md` (**Breadcrumb trail policy**) documents
the HOW. This ADR records the WHY.

## Revisit triggers

1. The app gains a third authenticated shell (e.g. `seller/`). The skip list (`portal`,
   `admin`) must include the new area root.
2. A future design wants the area shown in the trail after all (e.g. cross-area deep links
   where the shell is ambiguous). At that point reconsider the omission.
