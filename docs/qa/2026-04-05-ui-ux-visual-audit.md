---
TITLE: UI/UX Visual Audit — Blueprint Boilerplate
AI_CONTEXT: load-always
DEPENDENCIES: []
TECH: [nextjs, shadcn, tailwind]
---

# UI/UX Visual Audit

Systematic visual audit of every page, tab, block, modal, drawer, and sheet in the Blueprint app.
Goal: find better UI/UX alternatives in shadcnblocks, enforce design system consistency, and ensure structural quality.

**Started:** 2026-04-05
**Method:** Screenshots + browser evaluation + code trace + component research
**Tracking:** Per-section status (Pending / In Review / Issues Found / Fixed / Clean)

---

## Legend

| Status       | Meaning                                    |
| ------------ | ------------------------------------------ |
| Pending      | Not yet reviewed                           |
| In Review    | Screenshots captured, analysis in progress |
| Issues Found | Findings logged below, not yet fixed       |
| Fixed        | Fixes applied and visually verified        |
| Clean        | No issues found                            |

| Severity | Meaning                                               |
| -------- | ----------------------------------------------------- |
| critical | Broken, wrong semantics, wrong variant                |
| major    | Clearly wrong, visible inconsistency                  |
| minor    | Polish, density, subtle misalignment                  |
| research | Possible better component alternative in shadcnblocks |

---

## Phase 1 — Admin Section

### 1A. `/admin/users` — Users Table Page

**Status:** Fixed (critical items)
**Screenshots:** 2026-04-05 (user provided)

#### Findings

| #    | Severity | Element                          | Issue                                                                                                                                | Fix                                                                                       |
| ---- | -------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| 1A-1 | critical | Status column                    | Plain text "Active"/"Deactivated" — no Badge. Inconsistent with Role column which uses badges                                        | Add `<Badge variant="outline">` for Active, `<Badge variant="secondary">` for Deactivated |
| 1A-2 | critical | AlertDialog — Deactivate action  | "Confirm" button is primary blue for a destructive action. Should use `variant="destructive"`                                        | Change `AlertDialogAction` to use destructive styling                                     |
| 1A-3 | major    | AlertDialog — Change Role action | "Confirm" button is primary blue. For a role change (neutral mutation), primary is acceptable but needs consistent pattern with 1A-2 | Review after 1A-2 fix, ensure all destructive confirmations use destructive variant       |
| 1A-4 | minor    | "Joined" column                  | Shows only date ("Apr 5, 2026"). No relative time or time component — less scannable for recent entries                              | Optional: add relative time tooltip on hover                                              |
| 1A-5 | research | Table block                      | Evaluate shadcnblocks `tables/` category for a richer user management table block                                                    | Check shadcnblocks for admin user table patterns                                          |

#### Files

- `components/admin/admin-users-table.tsx`
- `app/(app)/admin/users/columns.tsx`

---

### 1B. `/admin/audit-logs` — Audit Log Table Page

**Status:** Fixed (critical items)
**Screenshots:** 2026-04-05 (user provided)

#### Findings

| #    | Severity | Element       | Issue                                                                                                                                                                 | Fix                                                                                                                                                       |
| ---- | -------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1B-1 | major    | Action badges | All actions use the same neutral/outline style (created, updated, deactivated, reactivated, signup, role_changed, profile_updated). No semantic color differentiation | Map actions to semantic badge variants: created/reactivated/signup → success, deactivated → destructive, updated/role_changed/profile_updated → secondary |
| 1B-2 | minor    | Entity column | Shows raw text "setting seed-audit-0..." with truncation and no visual structure. Type and ID are mixed                                                               | Consider: Entity type as small badge/chip + ID as muted mono text                                                                                         |
| 1B-3 | minor    | Toolbar width | 4 controls in a row (search + 2 selects + date range) is crowded. Date range button spans full width on mobile                                                        | Already `lg:flex-row` — check tablet viewport                                                                                                             |
| 1B-4 | research | Table block   | Evaluate shadcnblocks for audit log / activity log table patterns                                                                                                     | Check shadcnblocks `tables/` and `dashboards/`                                                                                                            |

#### Files

- `components/admin/admin-audit-log-table.tsx`
- `app/(app)/admin/audit-logs/columns.tsx`
- `lib/admin/utils.ts` — `getActionVariant()` function (currently returns no variant)

---

### 1C. Audit Log Entry Sheet (right panel on row click)

**Status:** Issues Found
**Screenshots:** 2026-04-05 (user provided)

#### Findings

| #    | Severity | Element                             | Issue                                                                                                                         | Fix                                                                                                                                   |
| ---- | -------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1C-1 | major    | Changes section — Before/After JSON | Raw `<pre>` JSON blocks with muted background. No visual diff, no syntax highlighting. Hard to scan for what actually changed | Add a simple diff view: highlight changed keys in yellow/green; or use a two-column before/after layout with changed keys highlighted |
| 1C-2 | minor    | Sheet content height                | Short entries leave large empty whitespace at the bottom of the full-height sheet                                             | Sheet is correct behavior (full viewport). Could add a "Related entries" section or similar to fill value                             |
| 1C-3 | minor    | Action badge                        | Uses same badge as table list. Could use semantic color to match 1B-1 fix                                                     | Align with 1B-1 after that fix                                                                                                        |
| 1C-4 | research | Detail panel block                  | Evaluate shadcnblocks for detail/inspector panel patterns                                                                     | Check shadcnblocks `drawers/` and `cards/`                                                                                            |

#### Files

- `components/admin/admin-audit-log-table.tsx` (Sheet is inline in this file)

---

## Phase 2 — Account Section

### 2A. `/portal/account` — Account Page (tabs container)

**Status:** Fixed (critical items)
**Screenshots:** 2026-04-05 (user provided: Profile, Security, Notifications tabs)

#### Critical: Card wrapping inconsistency vs Settings page

**Settings page** wraps EVERY section in a `<Card>` with border and padding.
**Account page** uses `<h2>` headings + `<Separator>` dividers — NO cards anywhere.
These are structurally the same type of page (settings-like) but visually inconsistent.

#### 2A-1: Profile tab

| #      | Severity | Element           | Issue                                                                                        | Fix                                                                                       |
| ------ | -------- | ----------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 2A-1-1 | major    | Section structure | No Card wrapping. "Personal information" section is raw content with h2                      | Wrap in `<Card>` with `<CardHeader>` + `<CardContent>` to match Settings page             |
| 2A-1-2 | minor    | Avatar row        | Avatar (large initials circle) + "Upload photo" button side by side is functional but sparse | Consider a richer avatar row: avatar left, name + email right, Upload button below avatar |
| 2A-1-3 | minor    | Form fields       | Only First name + Last name. Very minimal. OK for boilerplate but form is extremely sparse   | Add a short helper text "Changes take effect immediately" or show current avatar preview  |

#### 2A-2: Security tab

| #      | Severity | Element             | Issue                                                                                                                       | Fix                                                                                                    |
| ------ | -------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 2A-2-1 | major    | Section structure   | 4 sections (Password, Email, Session mgmt, Danger zone) separated by `<Separator>` without Cards                            | Each section needs a `<Card>` wrapper to match Settings tab structure                                  |
| 2A-2-2 | minor    | Password section    | "Update password" button appears faded/disabled (light blue) before input — intentional if form empty, but visually unclear | Ensure button is visually disabled with `disabled` prop and cursor-not-allowed, not just muted styling |
| 2A-2-3 | minor    | Session management  | "Active" badge is plain text outline. "Sign out all other devices" is an outline button. Clean but under-designed           | Consider a small sessions card with device icon + session info                                         |
| 2A-2-4 | research | Security tab layout | Shadcnblocks likely has security/account settings patterns                                                                  | Check shadcnblocks `settings/` and `accounts/`                                                         |

#### 2A-3: Notifications tab

| #      | Severity | Element                   | Issue                                                                                                               | Fix                                                                                               |
| ------ | -------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 2A-3-1 | minor    | "Coming soon" empty state | Generic empty state. No action CTA. For a boilerplate template, could show a wireframe preview of what will be here | Consider adding a link/note "This tab is a placeholder — implement notification preferences here" |

---

## Phase 3 — Admin Settings

---

## Phase 3 — Admin Settings

### 3A. `/admin/settings` — App Settings Tabs

**Status:** Issues Found
**Screenshots:** 2026-04-05 (user provided: all 4 tabs)

#### 3A-1: General tab (Brand + Danger Zone)

| #      | Severity | Element             | Issue                                                                                                                  | Fix                                                                                               |
| ------ | -------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 3A-1-1 | minor    | Danger zone section | Uses `⚠ Danger zone` with triangle icon as plain text heading, not in a Card. Brand section IS in a Card. Inconsistent | Wrap Danger zone in its own Card (similar to Account/Security danger zone)                        |
| 3A-1-2 | minor    | Color picker field  | Shows hex `#2563EB` in a plain input with a color swatch square. Functional but visually primitive                     | Acceptable for boilerplate, but flag for future: a proper color picker popover would be better UX |
| 3A-1-3 | research | Brand settings form | Shadcnblocks likely has brand/appearance settings blocks                                                               | Check shadcnblocks `settings/` for branding/appearance patterns                                   |

#### 3A-2: Auth & Security tab

| #      | Severity | Element | Issue                                                                          | Fix               |
| ------ | -------- | ------- | ------------------------------------------------------------------------------ | ----------------- |
| 3A-2-1 | clean    | Overall | Authentication section wrapped in Card with divider rows. Clean and consistent | No changes needed |

#### 3A-3: Notifications tab

| #      | Severity | Element | Issue                                                                                   | Fix               |
| ------ | -------- | ------- | --------------------------------------------------------------------------------------- | ----------------- |
| 3A-3-1 | clean    | Overall | System notifications in Card with label + description + Switch rows. Very clean pattern | No changes needed |

#### 3A-4: Roles & permissions tab

| #      | Severity | Element           | Issue                                                                                                             | Fix                                                                                                     |
| ------ | -------- | ----------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 3A-4-1 | clean    | Permission matrix | Badge variants (Full=blue filled, Read=outline with info icon, None=outline with dash) are semantically excellent | No changes needed                                                                                       |
| 3A-4-2 | minor    | Footer note       | Long footnote text at the bottom of the matrix. Small and easy to miss                                            | Consider making it a `<p className="text-muted-foreground text-xs">` with explicit link to ADR for devs |

---

## Phase 4 — Auth Pages

### 4A. `/login` — Login page

**Status:** Issues Found
**Screenshots:** 2026-04-05 (browser capture)

#### Findings

| #    | Severity | Element                   | Issue                                                                                                                                        | Fix                                                                          |
| ---- | -------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 4A-1 | minor    | Split layout — left panel | Placeholder testimonial "Your Name, Founder, Your Company" is clearly fork content but has no visual indicator (comment or dev-mode overlay) | Add `{/* fork: replace testimonial */}` comment. Acceptable for boilerplate. |
| 4A-2 | minor    | No "Back to home"         | Auth pages have no way to navigate back to `/` without browser history                                                                       | Acceptable for boilerplate — forkers add their own nav.                      |

#### Files

- `components/auth-split-layout.tsx`
- `components/login-form.tsx`

---

### 4B. `/sign-up` — Sign-up page

**Status:** Clean
**Screenshots:** 2026-04-05 (browser capture)

Same split layout as login. Consistent. No structural issues. Minimal form (email + password + confirm) is correct for boilerplate.

---

### 4C. `/forgot-password` — Forgot password page

**Status:** Issues Found
**Screenshots:** 2026-04-05 (browser capture)

#### Findings

| #    | Severity | Element         | Issue                                                                                                                                                                                               | Fix                                                               |
| ---- | -------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 4C-1 | major    | Layout mismatch | `/forgot-password` uses a **centered card** layout. `/login` and `/sign-up` use a **dark/white split** layout. Navigating Login → Forgot password is jarring — completely different visual language | Wrap forgot-password in `AuthSplitLayout` (same as login/sign-up) |
| 4C-2 | minor    | No back arrow   | No "← Back to login" link at top of card                                                                                                                                                            | Add back link above the card, or add it inside the form component |

#### Files

- `app/(auth)/forgot-password/page.tsx`
- `components/forgot-password-form.tsx`

---

## Phase 5 — Global Shell

### 5A. Sidebar + User Footer (`components/app-sidebar.tsx`)

**Status:** Issues Found
**Screenshots:** 2026-04-05 (browser capture)

#### Findings

| #    | Severity | Element                          | Issue                                                                                                                                                               | Fix                                                                   |
| ---- | -------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 5A-1 | major    | No "Account" link in sidebar nav | Account settings is only accessible through the "..." user footer dropdown — hidden, not discoverable. New users won't know where to find profile/security settings | Add "Account" link to sidebar Main section (above or below Dashboard) |
| 5A-2 | minor    | Sidebar section labels           | "Main" and "Admin" labels are lowercase and small. "Admin" section has no visual separator weight. Minor but slightly informal                                      | Acceptable for boilerplate; forkers customize labels                  |

#### Files

- `components/app-sidebar.tsx`

### 5B. Site Header / Top Bar

**Status:** Clean
**Screenshots:** 2026-04-05 (browser capture)

Header shows breadcrumb navigation (Portal > Dashboard) and sidebar toggle button. Clean, minimal. No issues.

### 5C. Notifications Bell

**Status:** Pending
Not captured — notification bell not visible in current dashboard state. Requires separate review.

---

## Phase 6 — Landing Page

### 6A. `/` — Landing / Root page

**Status:** Issues Found
**Screenshots:** 2026-04-05 (browser capture)

#### Findings

| #    | Severity | Element              | Issue                                                                                                                     | Fix                                                                           |
| ---- | -------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 6A-1 | minor    | Placeholder state    | Landing shows "Hey, admin@test.com! [Logout] [monitor icon]". The monitor icon is unclear (probably a link to dashboard). | For boilerplate, this is a placeholder. Add a code comment explaining intent. |
| 6A-2 | minor    | No marketing content | Landing is a blank placeholder. Expected for a boilerplate.                                                               | Note in README/comments that this is a fork-and-customize page.               |

---

## Phase 7 — Global Components (cross-cutting)

### 7A. Data Table System (`components/data-table/`)

**Status:** Pending — will synthesize findings from Phase 1 after fixes

### 7B. Responsive Dialog (`components/responsive-dialog.tsx`)

**Status:** Pending

### 7C. Cookie Consent Banner (`components/cookie-consent-banner.tsx`)

**Status:** Pending

---

## Consistency Audit (cross-phase)

Items that need verification across multiple sections once individual phases are done:

| Check                                                           | Sections                      | Status         |
| --------------------------------------------------------------- | ----------------------------- | -------------- |
| Badge variants: color = exception, neutral = norm               | 1A, 1B, 1C, 2A                | Partially done |
| AlertDialog destructive buttons use destructive variant         | 1A, 2A Security (danger zone) | Issues Found   |
| Sheet pattern: `!w-full sm:max-w-lg` + `overflow-y-auto`        | 1C, account sections          | Partial        |
| Overlay backdrop `bg-black/50` no blur                          | All modals/sheets             | Pending        |
| PageShell usage on all `(app)` pages                            | All app pages                 | Pending        |
| Toolbar breakpoint `lg:flex-row` (not `sm:`) in sidebar context | 1A, 1B, settings              | Pending        |
| Margin-free components (no `mt-*`/`mb-*` on root)               | All components                | Pending        |
| Semantic tokens only (no hardcoded colors)                      | All files                     | Pending        |

---

## Shadcnblocks Research Queue

Components to research before implementing fixes:

| Priority | Element                      | Category to check    | Status  |
| -------- | ---------------------------- | -------------------- | ------- |
| High     | Admin user table             | tables/              | Pending |
| High     | Audit log activity table     | tables/, dashboards/ | Pending |
| High     | Audit log detail panel/sheet | drawers/, cards/     | Pending |
| Medium   | Settings tabs layout         | settings/            | Pending |
| Medium   | Account profile form         | forms/               | Pending |
| Low      | Auth split layout            | auth/                | Pending |
| Low      | Notifications dropdown       | notifications/       | Pending |

---

## Fix Log

| Date       | Finding                                                           | File Changed                                                                                                 | Notes                                                                             |
| ---------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------ |
| 2026-04-05 | 1A-1: Status column — Badge already implemented (outline variant) | `app/(app)/admin/users/columns.tsx`                                                                          | Verified in code. Screenshot appeared plain due to `outline` rendering.           |
| 2026-04-05 | 1A-2: AlertDialog Deactivate — destructive variant                | `components/admin/admin-users-table.tsx`                                                                     | Added `variant={dialog?.type === "deactivate" ? "destructive" : "default"}`       |
| 2026-04-05 | 1B-1: Action badges — semantic colors                             | `lib/admin/utils.ts`, `app/(app)/admin/audit-logs/columns.tsx`, `components/admin/admin-audit-log-table.tsx` | `getActionVariant(action)` now returns success/destructive/warning/secondary      |
| 2026-04-05 | 1C-1: Before/After JSON — side-by-side layout                     | `components/admin/admin-audit-log-table.tsx`                                                                 | Two-column grid on lg+, sequential on mobile                                      |
| 2026-04-05 | 2A-1-1 + 2A-2-1: Account page Card wrapping                       | `components/account/account-tabs.tsx`                                                                        | All 4 sections (Profile, Password, Email, Sessions, Danger zone) wrapped in Cards |
| 2026-04-05 | 3A-1-1: Settings Danger zone — Card already present               | `components/admin/admin-settings-tabs.tsx`                                                                   | Verified: `<Card className="border-destructive">` already there.                  |
| 2026-04-05 | Legal pages — no inter-navigation                                 | `app/legal/layout.tsx`                                                                                       | Added "Terms of service                                                           | Privacy policy" nav links to layout header |
| 2026-04-05 | 4C-1: forgot-password layout mismatch                             | `app/(auth)/forgot-password/page.tsx`                                                                        | Wrapped in AuthSplitLayout (same as login/sign-up)                                |
| 2026-04-05 | 4C-1 also: update-password layout mismatch                        | `app/(auth)/update-password/page.tsx`                                                                        | Wrapped in AuthSplitLayout                                                        |
| 2026-04-05 | 5A-1: No "Account" link in sidebar                                | `components/app-sidebar.tsx`                                                                                 | Added Account link to mainItems                                                   |
| 2026-04-05 | C1: Entity column in audit logs                                   | `app/(app)/admin/audit-logs/columns.tsx`                                                                     | Entity type as Badge + ID as mono muted text                                      |
| 2026-04-05 | C2: "Joined" column — relative time                               | `app/(app)/admin/users/columns.tsx`                                                                          | Relative time display + absolute datetime on tooltip                              |
