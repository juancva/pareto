---
ID: OPS-SETUP-001
TITLE: Local Development Setup
AI_CONTEXT: Load when onboarding a new developer or troubleshooting environment issues.
DEPENDENCIES:
  - ../../architecture/technical-inventory/utilities.md
---

# Local Development Setup

## Prerequisites

- Node.js (LTS)
- pnpm (lockfile present -- use pnpm, not npm or yarn)
- A Supabase project ([create one](https://database.new))

## Environment Variables

Create `.env.local` with:

```env
NEXT_PUBLIC_SUPABASE_URL=[your-supabase-project-url]
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=[your-supabase-publishable-or-anon-key]
```

Both values are in [Supabase Dashboard > Project Settings > API](https://supabase.com/dashboard/project/_?showConnect=true).

Note: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is the new name for the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Both work during the transition period. See `agent-os/standards/supabase/env-variables.md`.

## Commands

| Command | Description |
|---------|-------------|
| `pnpm install` | Install dependencies |
| `pnpm dev` | Start dev server (port 3000) |
| `pnpm build` | Production build |
| `pnpm lint` | Run ESLint |

## shadcn/ui

Configured via `components.json` (New York style, RSC enabled). Install new components:

```bash
npx shadcn@latest add <component-name>
```

## Proxy Pattern

This project uses `proxy.ts` at root instead of `middleware.ts`. This is the Supabase starter kit pattern for session management. See `agent-os/standards/supabase/session-proxy-pattern.md`.

Do NOT create a `middleware.ts` file -- it would conflict with `proxy.ts`.

## Related Standards

- See `agent-os/standards/supabase/env-variables.md`
- See `agent-os/standards/global/env-management.md`
