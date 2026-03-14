---
TITLE: Component Inventory
AI_CONTEXT: DRY Guard -- check before creating any new component. Lists all existing components with their type and location.
DEPENDENCIES:
  - ../standards/docs-guidelines.md
TECH:
  - nextjs
  - supabase
---

# Component Inventory

## UI Components (shadcn/ui)

Installed via `npx shadcn@latest add <component>`. Do not hand-edit these files.

| Component | File | Description |
|-----------|------|-------------|
| Button | `components/ui/button.tsx` | Button with variants (default, destructive, outline, secondary, ghost, link) |
| Card | `components/ui/card.tsx` | Card container with Header, Title, Description, Content, Footer |
| Input | `components/ui/input.tsx` | Text input field |
| Label | `components/ui/label.tsx` | Form label |
| Badge | `components/ui/badge.tsx` | Badge with variants (default, secondary, destructive, outline) |
| Checkbox | `components/ui/checkbox.tsx` | Checkbox input |
| DropdownMenu | `components/ui/dropdown-menu.tsx` | Dropdown menu with trigger, content, items |

## Auth Components

| Component | File | Type | Description |
|-----------|------|------|-------------|
| LoginForm | `components/login-form.tsx` | Client | Email/password login via `signInWithPassword()`. Redirects to `/protected` on success. |
| SignUpForm | `components/sign-up-form.tsx` | Client | Registration via `signUp()` with password confirmation. Redirects to `/auth/sign-up-success`. |
| ForgotPasswordForm | `components/forgot-password-form.tsx` | Client | Password reset request via `resetPasswordForEmail()`. |
| UpdatePasswordForm | `components/update-password-form.tsx` | Client | New password submission via `updateUser({ password })`. Redirects to `/protected`. |
| AuthButton | `components/auth-button.tsx` | Server | Conditionally renders login link or user email + logout button based on session. |
| LogoutButton | `components/logout-button.tsx` | Client | Calls `signOut()` and redirects to `/auth/login`. |

## Provider Components

| Component | File | Type | Description |
|-----------|------|------|-------------|
| PostHogProvider | `components/providers/posthog-provider.tsx` | Client | Initializes PostHog client and wraps children with `PHProvider`. Skips initialization if `NEXT_PUBLIC_POSTHOG_KEY` is absent. Renders children undecorated until init completes. |

## Special Next.js Files

| File | Type | Description |
|------|------|-------------|
| `app/error.tsx` | Client | Root error boundary. Calls `reportError()` on unhandled React errors and renders a "Try again" recovery UI. |

## Layout Components

| Component | File | Type | Description |
|-----------|------|------|-------------|
| Hero | `components/hero.tsx` | Server | Landing page hero section |
| ThemeSwitcher | `components/theme-switcher.tsx` | Client | Dark/light mode toggle using `next-themes` |
| DeployButton | `components/deploy-button.tsx` | Server | Vercel deploy button link |
| EnvVarWarning | `components/env-var-warning.tsx` | Server | Warning banner when Supabase env vars are missing |
| NextLogo | `components/next-logo.tsx` | Server | Next.js SVG logo |
| SupabaseLogo | `components/supabase-logo.tsx` | Server | Supabase SVG logo |

## Tutorial Components

Template components for the starter kit tutorial. Remove when building real features.

| Component | File | Type | Description |
|-----------|------|------|-------------|
| ConnectSupabaseSteps | `components/tutorial/connect-supabase-steps.tsx` | Server | Tutorial step: connect Supabase project |
| SignUpUserSteps | `components/tutorial/sign-up-user-steps.tsx` | Server | Tutorial step: create first user |
| FetchDataSteps | `components/tutorial/fetch-data-steps.tsx` | Server | Tutorial step: query data with `.from().select()` |
| TutorialStep | `components/tutorial/tutorial-step.tsx` | Server | Reusable tutorial step wrapper |
| CodeBlock | `components/tutorial/code-block.tsx` | Server | Code snippet display |

## Related Standards

- See `agent-os/standards/frontend/component-patterns.md`
- See `agent-os/standards/global/this-project-structure.md`
