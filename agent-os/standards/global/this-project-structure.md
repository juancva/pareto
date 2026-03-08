# This Project's File Structure

Reference for where to put new files in this codebase.

## Current structure

```
app/                        ← Next.js App Router pages
├── layout.tsx              ← Root layout: ThemeProvider, fonts, metadata
├── page.tsx                ← Home page (public)
├── globals.css             ← Global styles, CSS variables for design tokens
├── auth/                   ← All auth pages (unauthenticated)
│   ├── login/page.tsx
│   ├── sign-up/page.tsx
│   ├── sign-up-success/page.tsx
│   ├── forgot-password/page.tsx
│   └── update-password/page.tsx
└── protected/              ← All authenticated pages
    ├── layout.tsx          ← Layout with nav (wraps all /protected/* pages)
    └── page.tsx            ← First authenticated page

components/
├── ui/                     ← shadcn/ui components — NEVER edit these directly
└── [name].tsx              ← Shared app components (auth-button, logout-button, etc.)

lib/
├── supabase/
│   ├── client.ts           ← Browser Supabase client
│   ├── server.ts           ← Server Supabase client (RSC, API routes)
│   └── proxy.ts            ← Session proxy (middleware equivalent)
└── utils.ts                ← cn() utility + hasEnvVars

proxy.ts                    ← Session management entry point (NOT middleware.ts)
```

## Where to put new things

| What | Where |
|---|---|
| New authenticated page | `app/protected/[name]/page.tsx` |
| New auth page | `app/auth/[name]/page.tsx` |
| New public page | `app/[name]/page.tsx` |
| Shared component | `components/[name].tsx` |
| shadcn component | `components/ui/[name].tsx` (via `pnpm dlx shadcn@latest add [name]`) |
| Utility function | `lib/utils.ts` (if small) or `lib/[name].ts` |
| New Supabase client type | Don't create — use the 3 existing ones |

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
