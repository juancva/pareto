# Cross-Platform Development: Shared vs Platform-Specific

Rules for deciding when code is shared and when it needs platform-specific variants.

## Decision Rule

**Start shared. Only split when a platform API is required.**

| Category      | Shared (default)                                              | Platform split (.web.ts / .native.ts)            |
| ------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| Logic         | Zod schemas, TS types, utility functions                      | Never                                            |
| Data          | TanStack Query hooks (if client import is from @pareto/db) | Supabase client (cookies vs AsyncStorage)        |
| Analytics     | Event names, property shapes                                  | PostHog SDK (posthog-js vs posthog-react-native) |
| File handling | Validation logic, size limits                                 | Upload UI (react-dropzone vs expo-image-picker)  |
| Storage       | Key names, serialization                                      | Secure storage (cookies vs expo-secure-store)    |

## Platform Resolution

Metro resolution order (most specific wins):

```
Component.ios.tsx
Component.android.tsx
Component.native.tsx
Component.web.tsx
Component.tsx          ← fallback (shared)
```

### Package exports field

For packages consumed by both web and mobile:

```jsonc
// packages/db/package.json
{
  "exports": {
    ".": {
      "react-native": "./client.native.ts",
      "browser": "./client.web.ts",
      "default": "./client.ts",
    },
  },
}
```

Metro requires `unstable_enablePackageExports = true` in `metro.config.js` for the exports field to work.

## Rules

- **UI components are NOT shared.** `apps/web/components/ui/` (shadcn/Radix) and `apps/mobile/components/ui/` (react-native-reusables/NativeWind) are independent directories. Never attempt to unify them.
- **Platform split files require a base interface.** Every `.web.ts` / `.native.ts` pair must have a shared `.ts` file that exports the TypeScript interface both implementations satisfy.

```ts
// packages/db/client.ts (base interface)
export interface SupabaseClientFactory {
  createClient(): SupabaseClient;
}

// packages/db/client.web.ts (web implementation)
// packages/db/client.native.ts (native implementation)
```

- **Platform files go in packages/ or lib/ only.** Never place `.web.tsx` or `.native.tsx` in `components/` directories. Each app owns its own components.
- **When in doubt, keep it shared.** Split only when you get a build error or runtime crash from a platform API import.

## Common Platform Splits

| Module             | Web                            | Native                 |
| ------------------ | ------------------------------ | ---------------------- |
| Supabase client    | `@supabase/ssr` (cookie-based) | `AsyncStorage` adapter |
| PostHog            | `posthog-js`                   | `posthog-react-native` |
| File upload        | `react-dropzone`               | `expo-image-picker`    |
| Secure storage     | `httpOnly cookies`             | `expo-secure-store`    |
| Navigation         | `next/navigation`              | `expo-router`          |
| Image optimization | `next/image`                   | `expo-image`           |

## Web-First Parity Flow

When a web feature needs a mobile counterpart, or when starting a new cross-platform feature, follow this order. Skipping steps causes drift, duplicated logic, and rework.

### Step 1: Inventory what already exists

Before writing any mobile code, check:

```bash
# Canonical hook in packages/hooks?
ls packages/hooks/src/ | grep -i "<entity>"

# Validator in packages/validators?
ls packages/validators/src/ | grep -i "<entity>"

# Pure util/type in packages/utils|types?
grep -rn "<symbol>" packages/utils/src/ packages/types/src/

# Does web hold this logic in apps/web/lib/ instead of packages/?
grep -rn "<symbol>" apps/web/lib/ apps/web/hooks/
```

If web has the logic in `apps/web/lib/` instead of `packages/`, that is a pre-existing SSoT violation. Promote it to `packages/` BEFORE consuming from mobile, otherwise mobile becomes a second consumer of a non-shared symbol and doubles the future migration cost.

### Step 2: Decide where each layer lives

| Layer | Location | Notes |
|---|---|---|
| DB schema, RLS, RPC | `supabase/migrations/` | Cross-platform by definition |
| Backend logic | RPC > Edge Function > Route Handler > Server Action | Server Actions fail mobile parity. See `global/backend-layer-selection` |
| Data hooks (TanStack Query wrappers) | `packages/hooks/src/` | ONE canonical hook per entity. See `global/entity-hook-ssot` |
| Validators (Zod) | `packages/validators/src/` | Shared form schemas |
| Types / DTOs | `packages/types/src/` | Generated from Supabase + manual DTO tiers |
| Pure utils | `packages/utils/src/` | No platform deps allowed (no `next/*`, no `expo-*`, no `react-native`) |
| Supabase client | `packages/db/` (via `.web.ts` / `.native.ts` split) | Already platform-resolved |
| Design tokens | `packages/config/tailwind/tokens.ts` | SSoT for Tailwind (web) and NativeWind (mobile) |
| UI components | `apps/web/components/` (shadcn) AND `apps/mobile/src/components/` (reusables) | NEVER shared. Implementation diverges, tokens unify |
| Screens / routes | `apps/web/app/` (App Router) AND `apps/mobile/src/app/` (Expo Router) | Each surface owns its routing tree |

### Step 3: Implement in order

```
1. DB migration (RPC + RLS)
2. Type generation (pnpm supabase:gen:types)
3. Validator in packages/validators/
4. Hook in packages/hooks/ (web AND mobile both import this)
5. Web UI in apps/web/components/ + apps/web/app/<route>/page.tsx
6. Mobile UI in apps/mobile/src/components/ + apps/mobile/src/app/<route>.tsx
```

Writing the hook inside `apps/web/hooks/` first pays step 4 twice (once in web, once in mobile) and lets mobile shape constraints bend the web hook later, causing churn.

### Step 4: Verify parity

Before claiming the feature shipped on both surfaces:

```bash
pnpm --filter @pareto/web typecheck && pnpm --filter @pareto/web test
pnpm --filter @pareto/mobile typecheck && pnpm --filter @pareto/mobile test
pnpm --filter @pareto/hooks test   # if hook test exists
```

## Anti-Patterns (flag on review)

- Hook for a domain entity created in `apps/web/hooks/` or `apps/mobile/src/hooks/` instead of `packages/hooks/`
- Validator duplicated in `apps/web/lib/validators/` and `apps/mobile/src/lib/validators/`
- Pure util (no platform deps) in `apps/web/lib/utils/` instead of `packages/utils/`
- `supabase.from()` or `supabase.rpc("get_*")` called directly from a screen instead of going through the entity hook
- Server Action (`"use server"`) for logic that mobile will also need (Vercel-only, blocks parity)
- UI component imported from `packages/ui/` (stub only per ADR-0060; tokens are the SSoT, not components)

## Related Standards and ADRs

- `global/backend-layer-selection` (RPC > EF > RH > SA)
- `global/entity-hook-ssot` (one canonical hook per entity)
- `frontend/mobile-auth-flow` (3-part native auth pattern)
- ADR-0060 (`packages/ui` stub intentional, tokens are SSoT)
- ADR-0061 (env sync between apps via `pnpm sync-env:mobile`)
- ADR-0062 (backend layer selection)
- ADR-0088 (entity-hook SSoT)
- ADR-0089 (cross-platform feature parity meta)

## Enforcement

- Edit-time: `~/.claude/rules/cross-platform-parity.md` flags mobile-only helpers that duplicate a `packages/` or `apps/web/` symbol
- Edit-time: `~/.claude/rules/entity-hook-ssot.md` flags direct `supabase.from/rpc` calls
- Edit-time: `~/.claude/rules/backend-layer-selection.md` flags Server Actions in monorepo with mobile
- Review-time: `code-reviewer`, `mobile-reviewer`, `architecture-reviewer` cite this standard
