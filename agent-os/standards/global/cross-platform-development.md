# Cross-Platform Development: Shared vs Platform-Specific

Rules for deciding when code is shared and when it needs platform-specific variants.

## Decision Rule

**Start shared. Only split when a platform API is required.**

| Category      | Shared (default)                                              | Platform split (.web.ts / .native.ts)            |
| ------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| Logic         | Zod schemas, TS types, utility functions                      | Never                                            |
| Data          | TanStack Query hooks (if client import is from @blueprint/db) | Supabase client (cookies vs AsyncStorage)        |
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
