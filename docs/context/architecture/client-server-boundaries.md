---
TITLE: Client/Server Boundary Patterns
AI_CONTEXT: Load when a module is flagged for importing server-only code in a Client Component, when touching lib/supabase/proxy.ts or lib/logging/, or when the production build fails with "importing a module that depends on server-only." Contains the server-only re-export trap pattern and its prevention checklist.
DEPENDENCIES:
  - ../../decisions/0106-client-safe-route-allowlists.md
TECH: [nextjs]
---

# Client/Server Boundary Patterns

Patterns that have caused real production build failures in this codebase. Each section names the trap, explains how it manifests, and gives a concrete detection and prevention recipe.

---

## Server-only re-export trap

**Discovered:** 2026-05-24. Caused 6 production build errors. Fixed in commit `4290f4ff`. ADR: `docs/decisions/0106-client-safe-route-allowlists.md`.

### What the trap is

Importing any constant (even a plain string array) from a module that contains `import "server-only"` makes that constant un-importable from Client Components. The constant itself may have zero server dependencies. It does not matter. Next.js App Router traces the entire import graph. If ANY file in the transitive chain has `import "server-only"`, the entire chain is flagged as server-only.

Example:

```
// apps/web/components/auth/sign-up-form.tsx  ("use client")
import { PUBLIC_AUTH_ROUTES } from "@/lib/supabase/proxy";

// apps/web/lib/supabase/proxy.ts
import { logError } from "@/lib/logging"; // <- chains to server-only

// apps/web/lib/logging/index.ts
import "server-only"; // <- the source of the restriction
```

Even though `PUBLIC_AUTH_ROUTES` is a plain `string[]` with no server dependencies, the import chain causes the build to fail.

### How it manifests

The production build (`pnpm build`) fails with an error like:

```
Error: You're importing a component that needs "server-only" but none of its parents are valid Server Components.
  This could be because you're importing it in a Client Component (marked with "use client").
```

The stack trace points deep into the chain, often NOT to the file that introduced the problem. You will see references to intermediary files (`proxy.ts`, `logging/index.ts`) rather than the root culprit (the shared constant living in the wrong place).

### Why `pnpm dev` does not catch it

Turbopack in development mode (the default for `pnpm dev` in Next.js 16) is more permissive about module boundary enforcement. It evaluates boundaries lazily and at runtime, so the import chain does not fail until the affected page is actually rendered. In `pnpm build`, Turbopack enforces boundaries statically at compile time for the entire graph. This means a codebase can run in dev for days without surfacing a boundary violation that will break every production build.

**Rule:** always run `pnpm build` before merging any PR that touches `auth/`, `middleware.ts`, `proxy.ts`, `logging/`, or any file with `import "server-only"`.

### Detection pattern

A constant is a candidate for the trap when ALL of these are true:

1. The constant is semantically simple (a string array, a set of paths, a config object with no functions).
2. The constant needs to be imported by Client Components (forms, buttons, interactive widgets).
3. The constant currently lives in a file that also imports server-side infrastructure (logging, Supabase service clients, `cookies()`, `headers()`).

Grep check to find violation candidates:

```bash
# Find files that export simple constants AND import server-only infrastructure
grep -r "import.*server-only" apps/web/lib/ --include="*.ts" -l
# Then for each file, check if it also exports constants used in "use client" files
grep -r "from.*proxy\|from.*logging" apps/web/components/ --include="*.tsx"
```

### Prevention

Extract any constant intended for shared client+server use to a client-safe module at the domain layer:

- Good location: `lib/auth/routes.ts` (auth domain, client-safe by design)
- Bad location: `lib/supabase/proxy.ts` (infrastructure layer, imports logging)
- Bad location: `lib/logging/` (always server-only by definition)

Client-safe modules MUST NOT import:
- `import "server-only"`
- `cookies()` or `headers()` from `next/headers`
- The Supabase service-role client
- Any file in `lib/logging/`

After extracting, have the original file re-export the constant for backward compatibility:

```typescript
// lib/supabase/proxy.ts (back-compat re-export, no new callers should use this)
export { PUBLIC_AUTH_ROUTES, isPublicRoute } from "@/lib/auth/routes";
```

**Standing recommendation:** add `pnpm build` as a required step in the CI pipeline for any PR that touches the auth/middleware/proxy/logging surface. This converts a latent build failure into an immediate CI failure.

---

*Last updated: 2026-05-24*
