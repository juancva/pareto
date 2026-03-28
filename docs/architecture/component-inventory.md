---
TITLE: Component Inventory and Template Audit
AI_CONTEXT: Load when auditing components, reviewing design system compliance, planning UI work, or onboarding to the codebase. Contains the full inventory of every page, component, and utility with origin, design system compliance, and protect-prebuilt-code verdicts.
DEPENDENCIES:
  - docs/architecture/technical-inventory/components.md
  - docs/product/app-snapshot.md
TECH: [nextjs, supabase, shadcn]
---

# Component Inventory and Template Audit

**Audit date:** 2026-03-27 (foundation cleanup: demo components removed, G1-G5 resolved)
**Template base commit:** `7a6979e` (official Supabase Next.js starter)
**Current branch:** `dev`

---

## 1. Template Pages

Pages that came with the Supabase starter template.

| File | Purpose | Classification | Modified? | Uses shadcn? | Semantic tokens? | Verdict |
|------|---------|---------------|-----------|-------------|-----------------|---------|
| `app/page.tsx` | Minimal landing page placeholder | Clean placeholder | Rewritten | No | Yes | Keep (minimal, fork-ready) |
| `app/protected/page.tsx` | Minimal authenticated dashboard placeholder | Clean placeholder | Rewritten (metadata: "Dashboard") | No | Yes (bg-accent, text-foreground) | Keep (minimal, fork-ready) |
| `app/layout.tsx` | Root layout: font, theme, providers | Layout | Yes (Toaster richColors closeButton position="bottom-right" added) | No | Yes (bg-background via globals.css) | Keep |
| `app/(auth)/login/page.tsx` | Thin wrapper for LoginForm | Auth core | No | No | Yes | Keep as-is |
| `app/(auth)/sign-up/page.tsx` | Thin wrapper for SignUpForm | Auth core | No | No | Yes | Keep as-is |
| `app/(auth)/forgot-password/page.tsx` | Thin wrapper for ForgotPasswordForm | Auth core | No | No | Yes | Keep as-is |
| `app/(auth)/update-password/page.tsx` | Thin wrapper for UpdatePasswordForm | Auth core | No | No | Yes | Keep as-is |
| `app/(auth)/sign-up-success/page.tsx` | Success screen (email confirmation flow) | Auth core | No | Card | Yes | Keep (unused now; needed when email confirm enabled) |
| `app/(auth)/error/page.tsx` | Auth error display (distinct from root `app/error.tsx` error boundary) | Auth core | No | Card | Yes | Keep as-is |

### Template Route Handlers (not pages)

| File | Purpose | Modified? | Verdict |
|------|---------|-----------|---------|
| `app/(auth)/callback/route.ts` | OAuth code-for-session exchange + safe redirect | Removed (ADR-0027) | Moved to `features/social-auth` feature module |
| `app/(auth)/confirm/route.ts` | Email OTP token verification | No | Keep as-is |

---

## 2. Template Components

| File | Purpose | Classification | Uses shadcn? | Semantic tokens? | Modified? | Verdict |
|------|---------|---------------|-------------|-----------------|-----------|---------|
| `components/auth-button.tsx` | Server component: login/signup links or logout | Auth core | Button | Yes | Yes (extracted LogoutButton) | Keep; compliant UI change |
| `components/logout-button.tsx` | Client component: signOut + redirect | Auth core | Button | Yes | New (not in template) | Keep |
| `components/login-form.tsx` | Email/password login | Auth form | Card, Button, Input, Label | Yes | Yes (OAuth row removed per ADR-0027) | Keep |
| `components/sign-up-form.tsx` | Email/password signup + validation | Auth form | Card, Button, Input, Label | Yes | Yes (OAuth row removed per ADR-0027) | Keep |
| `components/forgot-password-form.tsx` | Password reset request with success state | Auth form | Card, Button, Input, Label | Yes | Minimal | Keep |
| `components/update-password-form.tsx` | New password with session detection | Auth form | Card, Button, Input, Label | Yes | Yes (rewritten with validation) | Keep; see section 6 |
| `components/theme-switcher.tsx` | Light/dark/system dropdown | Utility | Button, DropdownMenu | Yes | No | Keep |

---

## 3. Custom Components (Phase 1C)

All built from scratch after the template.

### Account Management

| File | Purpose | shadcn components | Semantic tokens? | Status | Dependencies |
|------|---------|------------------|-----------------|--------|-------------|
| `components/account/account-page-skeleton.tsx` | Suspense fallback skeleton for the account page (5 section blocks + Separator) | Skeleton, Separator | Yes | Working | components/ui/skeleton, components/ui/separator |
| `components/account/profile-form.tsx` | Edit name + upload/remove avatar | Button, Input, Label | Yes | Working | use-profile, avatars, observability, user-avatar |
| `components/account/password-form.tsx` | Change password with strength meter | Button, Input, Label | Yes (bg-destructive, bg-primary for meter) | Working | supabase/client, errors, validate-password |
| `components/account/email-change-form.tsx` | Change email with pending state | Button, Input, Label | Yes | Working | supabase/client, errors |
| `components/account/sessions-list.tsx` | Current session + sign out others | Card, Badge, AlertDialog | Yes | Working | supabase/client, errors |
| `components/account/danger-zone.tsx` | Deactivate account with typed confirmation | Dialog, Button, Input, Label | Yes | **Stub** (RPC missing) | supabase/client, errors |

### Auth

| File | Purpose | shadcn | Status | Dependencies |
|------|---------|--------|--------|-------------|
| `components/auth/oauth-button.tsx` | Reusable OAuth button (Google/GitHub) | Button | Removed (ADR-0027) | Moved to `features/social-auth` feature module |

### Providers

| File | Purpose | Status |
|------|---------|--------|
| `components/providers/posthog-provider.tsx` | PostHog init (no-ops when env absent) | Working |
| `components/providers/query-provider.tsx` | React Query + devtools (dev-only, lazy) | Working |

### Custom UI Extension

| File | Purpose | Status |
|------|---------|--------|
| `components/ui/user-avatar.tsx` | Avatar with initials fallback | Working |

---

## 4. Custom Utilities (lib/)

| File | Purpose | Dependencies |
|------|---------|-------------|
| `lib/auth/guards.ts` | `requireAuth()`, `requireActiveUser()`, `requireRole()` | supabase/server, auth/types |
| `lib/auth/validate-password.ts` | Password policy (8+ chars, upper, lower, number) | None |
| `lib/auth/types.ts` | JwtClaims, AppRole, UserProfile, AuthGuardResult | @supabase/supabase-js |
| `lib/supabase/errors.ts` | `toAppError()`, `handleAuthError()` | @supabase/supabase-js, observability |
| `lib/supabase/service.ts` | Service-role client (server only) | @supabase/ssr |
| `lib/observability/index.ts` | reportError, trackEvent, identifyUser, resetUser | posthog-js, posthog-node |
| `lib/observability/environment.ts` | isObservabilityEnabled(), getEnvironment() | None |
| `lib/logging/index.ts` + `types.ts` | DB logging: logError, logAudit, logAnalytics, logIntegration | supabase/service, observability |
| `lib/storage/avatars.ts` | uploadAvatar (compress + upload), removeAvatar | browser-image-compression, supabase/client |
| `lib/hooks/use-profile.ts` | useProfile, useUpdateProfile (React Query) | supabase/client, errors, query-keys |
| `lib/hooks/use-app-settings.ts` | useAppSettings, useUpsertAppSetting | supabase/client, errors, query-keys |
| `lib/query-config.ts` | CACHE_TIERS (staleTime constants) | None |
| `lib/query-keys/profile.ts` | Query key factory for profile | None |
| `lib/query-keys/app-settings.ts` | Query key factory for app settings | None |
| `lib/types/dto-tiers.ts` | ProfileRef, ProfileSummary, ProfileDetail | database.types |
| `lib/utils/initials.ts` | getInitials(firstName, lastName, email) | None |

---

## 5. shadcn/ui Components Installed

27 files in `components/ui/`. **10 actively used, 16 unused, 1 custom.**

| Component | Used by | Status |
|-----------|---------|--------|
| alert-dialog | sessions-list | **Used** |
| alert | (none) | Unused |
| avatar | user-avatar | **Used** |
| badge | sessions-list | **Used** |
| button | Everywhere | **Used** |
| calendar | (none) | Unused |
| card | Auth forms, account, sign-up-success, error | **Used** |
| checkbox | (none) | Unused |
| command | (none) | Unused |
| dialog | danger-zone | **Used** |
| dropdown-menu | theme-switcher | **Used** |
| form | (none; forms use manual Zod) | Unused |
| input | Auth forms, account forms | **Used** |
| label | Auth forms, account forms | **Used** |
| pagination | (none) | Unused |
| popover | (none) | Unused |
| scroll-area | (none) | Unused |
| select | (none) | Unused |
| separator | account page | **Used** |
| sheet | (none) | Unused |
| skeleton | account-page-skeleton | **Used** |
| sonner | `<Toaster>` mounted in `app/layout.tsx` (richColors, closeButton, position="bottom-right") | **Used** |
| switch | (none) | Unused |
| table | (none) | Unused |
| tabs | (none) | Unused |
| textarea | (none) | Unused |
| tooltip | (none) | Unused |
| user-avatar | profile-form | **Used** (custom, not shadcn) |

---

## 6. Protect-Prebuilt-Code Audit

Rule: `.claude/rules/protect-prebuilt-code.md`

### Modified template files

| File | What changed | Classification | Verdict |
|------|-------------|---------------|---------|
| `app/layout.tsx` | Added PostHogProvider, QueryProvider, Geist font, Toaster (richColors, closeButton, position="bottom-right") | Extension (providers) + Config | **Compliant** |
| `app/protected/page.tsx` | getClaims() replaces getUser() | Logic (auth call) | **Compliant** (follows Supabase guidance for Fluid compute) |
| `lib/supabase/proxy.ts` | Added returnUrl preservation on redirect | Logic extension | **Compliant** (core pattern untouched) |
| `components/auth-button.tsx` | Extracted signOut to LogoutButton client component | UI restructure | **Compliant** (auth logic unchanged) |
| `components/login-form.tsx` | Redirect to /protected; OAuth row removed (ADR-0027) | UI extension + config | **Compliant** |
| `components/sign-up-form.tsx` | Password confirm + redirect to /account; OAuth row removed (ADR-0027) | UI extension + validation | **Compliant** (password validation is extension, not core auth change) |
| `components/update-password-form.tsx` | Rewritten: onAuthStateChange session detection, strength meter, expired link handling. Skeleton component added, aria-invalid/aria-describedby added to inputs. | Compliant | Auth calls (`updateUser`) unchanged. |

**Summary:** All modifications are compliant or justified. No violations found.

---

## 7. Design System Compliance Summary

### Tokens
- **Zero violations** in custom code. All components use semantic tokens (`bg-background`, `text-foreground`, `text-muted-foreground`, `bg-destructive`, etc.)
- Hardcoded brand colors exist only in SVG logos (intentional)

### Font
- Geist Sans via `next/font/google`. Correctly applied via className on `<body>`.

### Dark mode
- All components use CSS variable tokens. Dark mode works automatically via `ThemeProvider` + `.dark` class.

### shadcn/ui usage
- All auth forms use Card, Button, Input, Label consistently
- All account components use appropriate shadcn primitives (Dialog, AlertDialog, Badge, Card, Separator)

---

## 8. Known Gaps (actionable)

G1-G5 resolved in foundation cleanup (2026-03-27).

| # | Gap | Severity | File |
|---|-----|----------|------|
| G6 | `danger-zone.tsx` calls non-existent `deactivate_my_account` RPC | Known stub | `components/account/danger-zone.tsx` |
| G7 | 16 shadcn/ui components installed but unused | Nice-to-have | `components/ui/` |
| G8 | `sign-up-success` page unused (email confirm disabled, redirect goes to /account) | Info | `app/(auth)/sign-up-success/page.tsx` |

### Resolved Gaps

| # | Gap | Resolution | Date |
|---|-----|------------|------|
| G1 | `Toaster` never mounted (toast calls silently failed) | `<Toaster richColors closeButton position="bottom-right">` added to `app/layout.tsx` | 2026-03-27 |
| G2 | `app/error.tsx` used raw `<button>` instead of shadcn Button | Replaced with `<Button variant="outline">` | 2026-03-27 |
| G3 | `update-password-form.tsx` used custom animate-pulse divs | Replaced with shadcn `<Skeleton>` component | 2026-03-27 |
| G4 | Layout metadata said "Next.js and Supabase Starter Kit" | Updated to reflect Blueprint boilerplate | 2026-03-27 |
| G5 | 9 demo/tutorial components present (hero, logos, deploy button, env warning, 5 tutorial components) | All deleted; pages replaced with minimal placeholders | 2026-03-27 |

---

## 9. Applicable Standards and Rules

27 frontend standards in `agent-os/standards/frontend/` apply to this codebase. Key ones for the cleanup:

| Standard | Relevance |
|----------|-----------|
| `async-ui-states.md` | Every async op needs loading/error/empty/success states |
| `accessibility-baseline.md` | aria-invalid, aria-describedby on inputs, focus-visible, 4.5:1 contrast |
| `interactive-states.md` | 44px touch targets, focus-visible rings, DialogTitle required |
| `form-patterns.md` | Schema validation, aria attributes, disable while pending |
| `form-handler-guard.md` | Prevent double-submit |
| `toast-notification-system.md` | Sonner for action feedback, not form validation |
| `modal-sheet-drawer-patterns.md` | Dialog/Sheet decision, cleanup, DialogTitle required |
| `component-patterns.md` | Named exports, cn(), no business logic in UI |
| `platform-first-ui.md` | 6-tier lookup before custom components |
| `tailwind-design-tokens.md` | Semantic tokens only |
| `typography-spacing-system.md` | Tailwind type scale, space-y for rhythm |
| `responsive-design-patterns.md` | Mobile-first, 44px targets |
| `error-boundary-strategy.md` | Error boundaries per route, offer retry |
| `graceful-degradation.md` | Fallbacks for network failures |

---

## 10. Recommendations

### Open Items

1. **Implement `deactivate_my_account` RPC** — `danger-zone.tsx` calls it but the RPC is not yet in DB (G6, Phase 1D)
2. **Audit forms** against `form-patterns.md` and `accessibility-baseline.md` — aria-invalid/aria-describedby added to all forms (2026-03-27); further audit for touch targets and async states still recommended
3. **Remove or keep unused shadcn components** (G7) — 16 components unused; keep as forward-looking installs or remove to reduce bundle
4. **Decide on shadcn preset migration** (Vega/Nova/etc.) per `docs/design-system/migration-notes.md`
