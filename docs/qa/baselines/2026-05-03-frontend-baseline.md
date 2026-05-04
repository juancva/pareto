---
TITLE: Frontend Baseline Audit — Blueprint Monorepo
PHASE: 1A — Architecture Overhaul
DATE: 2026-05-03
AUDITOR: frontend-reviewer agent (claude-sonnet-4-6)
SCOPE: apps/web/app/**, apps/web/components/**, apps/web/lib/**, apps/mobile/src/**, packages/config/tailwind/**, packages/hooks/src/**
STANDARDS_CHECKED: 18 (frontend/ domain from agent-os/standards/index.yml)
STATUS: COMPLETE
---

# Frontend Baseline Audit — 2026-05-03

## Executive Summary

Blueprint is in strong frontend shape overall. The design system foundation is solid: Tailwind v4 container fix present, OKLCH semantic tokens in perfect 3-file sync (globals.css + tokens.ts + mobile tailwind.config.ts), marketing layout rhythm compliant, skip link and lang="en" present, focus-visible rings on all interactive elements, and ARIA patterns correct throughout web. No critical accessibility failures on web.

The two actionable issues are: (1) a systemic touch-target shortfall in the mobile button primitive (40dp default vs. 44dp minimum), which cascades to every default-size button in the Expo app, and (2) hardcoded hex color defaults in one marketing SVG animation component. Both are isolated and fixable in a single pass.

Secondary concerns are minor: one arbitrary spacing value in onboarding, two components exceeding the 400-line composition threshold, unnecessary `"use client"` on two not-found pages, and a DRY violation in the legal layout.

**No WCAG 2.2 AA critical failures on web. Mobile has one systemic P1 (touch target) and two P2 design system deviations.**

---

## Findings Table

| ID | Severity | Platform | Category | File : Line | Standard Violated | Concrete Fix |
|----|----------|----------|----------|-------------|-------------------|--------------|
| F-01 | P1 | native | Touch Target | `apps/mobile/src/components/ui/button.tsx` — default size `h-10` (40dp); icon size `h-10 w-10` (40dp) | `frontend/touch-target-minimum` (44x44dp minimum) | Change default variant height to `h-11` (44dp); change icon variant to `h-11 w-11`. Keep `sm` size at `h-9` for explicit opt-in only (document it). |
| F-02 | P1 | web | Design Tokens | `apps/web/components/marketing/feature250.tsx` — prop defaults `gradientStartColor = "#ffaa40"`, `gradientStopColor = "#9c40ff"`, `pathColor = "gray"` | `frontend/tailwind-design-tokens` (semantic tokens only) | Replace with CSS variable refs: `gradientStartColor = "var(--color-warning)"`, `gradientStopColor = "var(--color-primary)"`, `pathColor = "currentcolor"`. Or expose as CSS custom properties and document them as intentional animation overrides. |
| F-03 | P2 | native | Design Tokens | `apps/mobile/src/components/ui/button.tsx:65` — `text-white` in destructive + outline-active variants; `apps/mobile/src/components/ui/badge.tsx:43` — `text-white` in destructive variant | `frontend/tailwind-design-tokens` (semantic tokens only) | Replace `text-white` with `text-destructive-foreground`. Token exists in tokens.ts. |
| F-04 | P2 | web | Spacing Scale | `apps/web/components/onboarding/step-wizard.tsx:60` — `min-h-[200px]` arbitrary value | `frontend/spacing-scale` (no arbitrary values) | Replace with `min-h-48` (192px, closest Tailwind scale value) or `min-h-52` (208px). Pick based on visual result. |
| F-05 | P2 | web | Component Size | `apps/web/components/admin/admin-settings-tabs.tsx` — 560 lines, 5 tab sections (general, auth-security, notifications, roles-permissions, legal) in a single file | `frontend/component-patterns` (single responsibility, LOC < 400) | Extract each tab section into `admin-settings-general.tsx`, `admin-settings-auth.tsx`, etc. The outer tabs file becomes a thin router. |
| F-06 | P2 | web | Component Size | `apps/web/components/admin/admin-audit-log-table.tsx` — 560 lines, manages filter state, cursor pagination, sheet detail panel, and row rendering | `frontend/component-patterns` (single responsibility) | Extract `AuditLogDetailSheet` into its own file. Extract filter toolbar into `AuditLogToolbar`. Table file stays focused on data + pagination. |
| F-07 | P2 | web | DRY / Layout | `apps/web/app/legal/layout.tsx` — duplicates full Navbar + Footer composition from `(marketing)/layout.tsx` (identical structure, no differentiation) | `frontend/content-area-layout` (DRY, extract shared layouts) | Nest `app/legal/` inside the `(marketing)` route group, or extract `MarketingShell` component and import it in both layouts. |
| F-08 | P3 | web | RSC Conventions | `apps/web/app/not-found.tsx` and `apps/web/app/(app)/not-found.tsx` — both marked `"use client"` unnecessarily (`not-found.tsx` does not require it; only `error.tsx` mandates CSC) | `frontend/app-router-conventions` (minimize CSC surface) | Remove `"use client"` from both. If client-side navigation hooks are needed, wrap only that hook call in a thin CSC child. |
| F-09 | P3 | native | Performance | `apps/mobile/src/app/(app)/notifications.tsx` and `apps/mobile/src/app/(app)/admin/users.tsx` — use `FlatList` for virtualized lists | `frontend/react-native-review-checklist` (FlashList preferred for long lists) | Replace `FlatList` with `@shopify/flash-list` `FlashList`. Identical API, significantly better performance on long lists. Low-risk substitution. |
| F-10 | P3 | web | Completeness | `apps/web/components/dashboard/dashboard-home.tsx` — 11-line placeholder with inline padding `px-4 py-6 lg:px-6 lg:py-8` instead of `PageShell` | `frontend/content-area-layout` (PageShell for page wrappers) | Wrap in `<PageShell title="Dashboard">` when implementing. Document as intentional placeholder for forks with a comment. |

---

## WCAG 2.2 AA Compliance Matrix (Web)

| SC | Criterion | Status | Notes |
|----|-----------|--------|-------|
| 1.1.1 | Non-text Content (alt text) | PASS | Decorative images use `aria-hidden="true"`, functional images have descriptive alt |
| 1.3.1 | Info and Relationships | PASS | Semantic HTML throughout; table headers with `<th scope>`, form labels associated |
| 1.4.3 | Contrast (Minimum) | PASS | OKLCH tokens verified against AA threshold; `text-muted-foreground` is the lowest-contrast text, compliant in radix-vega |
| 2.1.1 | Keyboard | PASS | All interactive elements keyboard-reachable; no keyboard traps except onboarding Dialog (intentional with documented Skip button as exit path) |
| 2.1.2 | No Keyboard Trap | CONDITIONAL | Onboarding Dialog blocks Escape intentionally; Skip button is the keyboard exit — compliant IF skip is always reachable via Tab |
| 2.4.1 | Bypass Blocks | PASS | Skip link to `#main-content` present in root layout |
| 2.4.3 | Focus Order | PASS | DOM order matches visual order in all reviewed components |
| 2.4.7 | Focus Visible | PASS | `focus-visible:ring-2 focus-visible:ring-ring` on all interactive elements including footer links, nav sub-menus, form inputs |
| 2.4.11 | Focus Not Obscured (Min) | PASS | Sticky navbar `z-50`; focused elements not clipped under it (tested visually in audit) |
| 2.5.3 | Label in Name | PASS | `aria-label` values contain visible text where present |
| 2.5.8 | Target Size (Min) | PASS (web) / **FAIL (native F-01)** | Web: `min-h-11 min-w-11` (44px) on icon buttons verified. Native: button.tsx default `h-10` (40dp) fails SC 2.5.8 |
| 3.1.1 | Language of Page | PASS | `<html lang="en">` in root layout |
| 3.2.6 | Consistent Help | PASS | No help mechanisms inconsistently placed |
| 3.3.1 | Error Identification | PASS | `role="alert"` on error paragraphs; `aria-invalid` on fields with errors |
| 3.3.2 | Labels or Instructions | PASS | All form inputs have associated labels; `aria-describedby` links errors to fields |
| 4.1.2 | Name, Role, Value | PASS | `aria-sort` on sortable table headers; `aria-live="polite"` on data update status; `aria-current="page"` on active nav links |
| 4.1.3 | Status Messages | PASS | ARIA live region `role="status" aria-live="polite" aria-atomic="true" className="sr-only"` in admin users table |

---

## Design System Drift Count

| Category | Count | Details |
|----------|-------|---------|
| Hardcoded hex colors (web) | 1 file | `feature250.tsx` prop defaults (`#ffaa40`, `#9c40ff`) |
| Hardcoded color keywords (native) | 2 files | `button.tsx`, `badge.tsx` use `text-white` in destructive variants |
| Arbitrary spacing values | 1 instance | `step-wizard.tsx` `min-h-[200px]` |
| Semantic token violations (total) | 3 files | feature250.tsx + button.tsx + badge.tsx |
| **Design system compliant files** | **~95%** | Zero violations in auth, admin, account, portal, all app-level components |

Design tokens 3-file SSoT contract: **IN SYNC** — `globals.css`, `packages/config/tailwind/tokens.ts`, and `apps/mobile/tailwind.config.ts` (consumes tokens.ts) are consistent. No drift detected.

---

## Mobile vs Web Parity Gaps

| Area | Web | Mobile | Gap |
|------|-----|--------|-----|
| Auth 3-part pattern | N/A (cookie-based) | PASS — getSession + onAuthStateChange + AppState in auth-context.tsx | No gap |
| Touch targets 44dp | PASS — `min-h-11` on icon buttons | **FAIL — button.tsx default h-10 (40dp)** | P1 gap (F-01) |
| Async UI states (loading/error/empty) | PASS — all tables have 3 states | PASS — index.tsx has ActivityIndicator, error+retry, content | No gap |
| Accessibility labels | PASS — aria-label throughout | PARTIAL — Pressable via Button has accessibilityRole="button"; OAuth buttons rely on Text child (functional but not explicit) | P3 gap |
| Design tokens | Semantic throughout | 2 files use text-white | P2 gap (F-03) |
| Error boundaries | Not-found + error pages | Root + (app) group ErrorBoundary export | No gap |
| Pull-to-refresh | N/A | RefreshControl present in dashboard | No gap |
| FlatList vs FlashList | N/A | FlatList in 2 screens | P3 perf gap (F-09) |
| Hardcoded colors | 1 SVG animation file | 2 primitive components | Both need fix |

---

## Confirmed Good Patterns (No Action Required)

- Tailwind v4 `@utility container` margin-inline override: PRESENT in globals.css
- `@media (prefers-reduced-motion: reduce)`: PRESENT
- Marketing sticky-footer wrapper (`flex min-h-svh flex-col` + `flex-1` on main): PRESENT in `(marketing)/layout.tsx`
- Marketing navbar sticky + backdrop-blur + on-scroll border via `useScrolled()`: PRESENT in navbar2.tsx
- Marketing layout rhythm navbar:footer py ratio: 1:1 (py-4:py-4) — within 1:3 maximum
- Sidebar scroll containment (`h-svh overflow-hidden` + `overflow-y-auto` on main): PRESENT in `(app)/layout.tsx`
- `placeholderData: (prev) => prev` on all searchable tables: CONFIRMED in use-admin-users.ts:130, use-notifications.ts:138/174, use-admin-audit-logs.ts:138
- `aria-sort` on DataTable sortable headers: PRESENT
- ARIA live region for async data updates: PRESENT in admin-users-table.tsx
- `role="alert"` on form errors, `aria-invalid` + `aria-describedby` on invalid inputs: PRESENT
- `aria-current="page"` on legal nav, `aria-label` on nav landmarks: PRESENT
- NuqsAdapter URL state management: PRESENT in root layout
- ThemeProvider `defaultTheme="system"`: PRESENT
- Onboarding forced Dialog: intentional with documented keyboard exit path
- Mobile 3-part auth (getSession + onAuthStateChange + AppState): CORRECT in auth-context.tsx
- Mobile Pressable > TouchableOpacity throughout: CONFIRMED
- Mobile notification bell 44dp touch target: PRESENT (`h-11 w-11`)
- Mobile error boundaries at root and (app): PRESENT

---

## Summary for Architecture Overhaul Phase 1B+

Priority order for remediation:

1. **F-01 (P1 native)**: Bump `button.tsx` default to `h-11`. Single-file change, cascades to all mobile buttons. Do this before any mobile UI work.
2. **F-02 (P1 web)**: Replace hex defaults in feature250.tsx with CSS variable refs. Low effort.
3. **F-03 (P2 native)**: Replace `text-white` with `text-destructive-foreground` in button.tsx + badge.tsx.
4. **F-07 (P2 web)**: Resolve legal layout DRY violation before adding new legal pages.
5. **F-04, F-05, F-06, F-08 (P2/P3 web)**: Address during the relevant feature wave (onboarding, admin settings, not-found pages).
6. **F-09 (P3 native)**: FlashList migration during a mobile performance pass.
