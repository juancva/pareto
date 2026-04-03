---
TITLE: Mobile Audit Checklist
AI_CONTEXT: Run before Phase 1 (monorepo migration) to verify no new mobile-incompatible patterns crept into shared code.
DEPENDENCIES: [shared-code-inventory.md, web-only-inventory.md]
TECH: [domain]
---

# Mobile Audit Checklist

Pre-migration verification. Run these checks on files listed in `shared-code-inventory.md` before moving them to `packages/`.

## Detection Items

### 1. Browser globals in shared code

Search for `window.`, `document.`, `localStorage.`, `sessionStorage.`, `navigator.` in files moving to `packages/`.
**Pass:** Zero hits, or all hits are inside `.web.ts` files with `typeof window` guards.

### 2. Next.js imports in shared code

Search for `from 'next`, `from 'next/`, `from '@/app` in files moving to `packages/`.
**Pass:** Zero hits. All Next.js imports stay in `apps/web/`.

### 3. Supabase SSR imports in shared hooks

Search for `from '@supabase/ssr'` in `lib/hooks/`.
**Pass:** Zero hits. Hooks import from `lib/supabase/client` (becomes `@blueprint/db`).

### 4. react-dom imports in shared code

Search for `from 'react-dom'` in files moving to `packages/`.
**Pass:** Zero hits.

### 5. CSS-only dependencies in shared utils

Check if `lib/utils.ts` or `lib/utils/*` import CSS-specific libraries beyond `clsx`/`tailwind-merge`.
**Pass:** Only `clsx` and `tailwind-merge` (both work with NativeWind class strings).

### 6. Server-only markers in shared code

Search for `import 'server-only'` in files moving to `packages/`.
**Pass:** Zero hits. Server-only files stay in `apps/web/lib/`.

### 7. Direct Supabase table access in hooks

Search for `.from('` in `lib/hooks/`.
**Pass:** All data access via `.rpc('` (RPC-first pattern). Direct table access stays in server-only code.

### 8. Web-only PostHog imports

Search for `from 'posthog-js'` or `from 'posthog-node'` in files moving to `packages/`.
**Pass:** Zero hits. PostHog stays in `apps/web/lib/observability/`.

### 9. Auth cookie assumptions

Search for `cookies()`, `getClaims()`, `getUser()` from `next/headers` in shared code.
**Pass:** Zero hits in files moving to packages. These are web-only auth patterns.

### 10. Hardcoded NEXT*PUBLIC* env vars

Search for `NEXT_PUBLIC_` in files moving to `packages/`.
**Pass:** Zero hits. Shared packages use `process.env.EXPO_PUBLIC_*` or `process.env.NEXT_PUBLIC_*` via platform-resolved env module.

### 11. Non-RN-compatible dependencies

Cross-reference `package.json` dependencies against the forbidden list in `platform-package-rules.md`.
**Pass:** No forbidden deps are imported by files moving to packages.

### 12. Zod import consistency

Search for `from 'zod'` vs `from 'zod/v4'` in files moving to `packages/validators`.
**Pass:** All use `from 'zod/v4'` consistently.

## How to run

```bash
# Quick automated scan (run from repo root):
grep -rn "window\.\|document\.\|localStorage\.\|sessionStorage\." lib/hooks/ lib/utils/ lib/auth/types.ts lib/auth/password-schemas.ts types/
grep -rn "from 'next\|from '@supabase/ssr'" lib/hooks/ lib/utils/ lib/auth/types.ts
grep -rn "import 'server-only'" lib/hooks/ lib/utils/ types/
grep -rn "NEXT_PUBLIC_" lib/hooks/ lib/utils/ types/
```

All checks should return zero results for shared code files.
