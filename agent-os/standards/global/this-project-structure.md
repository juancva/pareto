# This Project's File Structure

Reference for where to put new files in this codebase.

## Current structure

```
app/                        ← Next.js App Router pages
├── layout.tsx              ← Root layout: ThemeProvider, fonts, metadata
├── page.tsx                ← Home page (public)
├── globals.css             ← Global styles, CSS variables for design tokens
├── (auth)/                 ← Auth pages route group (no sidebar)
│   ├── login/page.tsx
│   ├── sign-up/page.tsx
│   ├── sign-up-success/page.tsx
│   ├── forgot-password/page.tsx
│   └── update-password/page.tsx
└── (app)/                  ← Authenticated pages route group (sidebar layout)
    ├── layout.tsx          ← SidebarProvider + AppSidebar + SiteHeader
    ├── portal/page.tsx     ← Home page post-login
    ├── account/page.tsx    ← Account settings
    └── admin/              ← Admin pages (role=admin only)
        ├── users/page.tsx
        ├── audit-logs/page.tsx
        └── settings/page.tsx

components/
├── ui/                     ← shadcn/ui components — NEVER edit these directly
└── [name].tsx              ← Shared app components (auth-button, logout-button, etc.)

lib/
├── supabase/
│   ├── client.ts           ← Browser Supabase client
│   ├── server.ts           ← Server Supabase client (RSC, API routes)
│   └── proxy.ts            ← Session proxy (middleware equivalent)
└── utils.ts                ← cn() utility

proxy.ts                    ← Session management entry point (NOT middleware.ts)
```

## Where to put new things

| What                     | Where                                                                |
| ------------------------ | -------------------------------------------------------------------- |
| New authenticated page   | `app/(app)/[name]/page.tsx`                                          |
| New admin page           | `app/(app)/admin/[name]/page.tsx`                                    |
| New auth page            | `app/(auth)/[name]/page.tsx`                                         |
| New public page          | `app/[name]/page.tsx`                                                |
| Shared component         | `components/[name].tsx`                                              |
| shadcn component         | `components/ui/[name].tsx` (via `pnpm dlx shadcn@latest add [name]`) |
| Utility function         | `lib/utils.ts` (if small) or `lib/[name].ts`                         |
| New Supabase client type | Don't create — use the 3 existing ones                               |

## Component Placement

Components live in different locations depending on their source and purpose. The `aliases.ui` in `components.json` is a single value, so both shadcn and Supabase UI blocks land in `components/ui/`.

| Scenario                                           | Where                                          | Example                         |
| -------------------------------------------------- | ---------------------------------------------- | ------------------------------- |
| Pure shadcn primitive                              | `components/ui/` (CLI, read-only)              | `button.tsx`, `input.tsx`       |
| Supabase UI block                                  | `components/ui/` (same CLI path)               | `password-based-auth.tsx`       |
| Vercel AI Elements                                 | `components/ai-elements/` (auto-placed by CLI) | `message.tsx`                   |
| Behavioral wrapper of shadcn                       | `components/[name].tsx`                        | `error-state.tsx` (wraps Alert) |
| Feature composite (3+ components in one domain)    | `components/[feature]/`                        | `account/profile-form.tsx`      |
| Forked shadcn (approved per protect-prebuilt-code) | `components/[name].tsx` + comment              | Rare, needs approval            |

## Adding shadcn components

Always install via CLI — never copy-paste manually:

```bash
pnpm dlx shadcn@latest add button
pnpm dlx shadcn@latest add input
pnpm dlx shadcn@latest add form
```

## As the project grows

When `components/` has more than ~10 files, organize by feature:

```
components/
├── ui/                     ← shadcn (unchanged)
├── auth/                   ← auth-specific components
│   ├── login-form.tsx
│   └── auth-button.tsx
├── [feature]/              ← one folder per feature
└── shared/                 ← truly shared across features
```

Never import from `components/ui/` in server components unless the component has `"use client"` — Radix UI components are client-only.

## Monorepo Structure (after migration)

Target layout when the project migrates to a Turborepo monorepo:

```
apps/web/              Next.js 16 (moved from root)
apps/mobile/           Expo SDK 53
packages/config/       TS configs, design tokens
packages/types/        database.types.ts, DTO types
packages/validators/   Zod schemas
packages/utils/        cn, initials
packages/db/           Supabase client (.web.ts / .native.ts)
packages/hooks/        TanStack Query hooks
supabase/              Migrations, seed, edge functions (shared, at root)
```

Key points:

- `supabase/` stays at the repo root because migrations and edge functions are shared across web and mobile.
- `packages/db/` uses platform extensions (`.web.ts` / `.native.ts`) so the correct Supabase client resolves per platform.
- `packages/hooks/` contains TanStack Query hooks that both apps consume. Hooks import from `packages/db/`, never from app-level Supabase clients.
- `packages/config/` holds shared `tsconfig` bases, Tailwind design tokens, and ESLint configs.
- Each app has its own `tailwind.config.ts`, `next.config.ts` or `app.json`, and `.env.local`.
