---
TITLE: Expo Architecture
AI_CONTEXT: Load when building mobile features, debugging Metro/NativeWind issues, or understanding the mobile app structure. Covers Expo Router, NativeWind, shared packages, and dev workflow.
DEPENDENCIES:
  - ./native-auth-flow.md
  - ../monorepo-topology.md
TECH: [expo]
---

# Expo Architecture

## App Structure

```
apps/mobile/
  src/
    app/           Expo Router file-based routing
      _layout.tsx  Root layout (auth context, QueryClient)
      (auth)/      Auth routes (login, sign-up)
      (app)/       Authenticated routes (dashboard, account)
    components/    Mobile-specific components (react-native-reusables)
    lib/           Auth context, env config, utils
    global.css     NativeWind base styles
  assets/          Images, fonts
  app.json         Expo config (scheme, plugins)
  metro.config.js  Monorepo-aware Metro (expo/metro-config)
  tailwind.config.ts  NativeWind config (Tailwind CSS v3)
  eas.json         EAS build profiles (preview, staging, production)
```

## Expo Router

File-based routing mirrors the web app's route group structure:

| Convention | Purpose |
|------------|---------|
| `_layout.tsx` | Navigator definition (Stack, Tabs) |
| `(group)/` | Route group — no URL segment added |
| `+not-found.tsx` | 404 handler |
| `(auth)/` | Unauthenticated routes (login, sign-up) |
| `(app)/` | Authenticated routes (dashboard, account) |

The `(auth)/` and `(app)/` groups mirror the web app's route groups intentionally. Auth guarding happens inside the root `_layout.tsx` via `onAuthStateChange()`, not via a proxy/middleware.

## NativeWind

NativeWind brings Tailwind CSS to React Native via the `className` prop.

- **Requires Tailwind CSS v3** (not v4 — NativeWind is incompatible with v4)
- Base styles declared in `src/global.css`
- Design tokens shared via `@blueprint/config/tailwind/tokens` (SSoT)
- Use `className` on any React Native core component; NativeWind compiles it at build time

```tsx
// Correct
<View className="flex-1 bg-background px-4">
  <Text className="text-foreground text-base font-medium">Hello</Text>
</View>
```

Web uses Tailwind v4 (`apps/web`). Mobile uses Tailwind v3 (`apps/mobile`). These are independent configurations.

## Shared Packages

| Package | What it provides | Mobile resolution |
|---------|-----------------|-------------------|
| `@blueprint/db` | Supabase client | `client.native.ts` via Metro platform resolution — uses expo-secure-store for token persistence |
| `@blueprint/hooks` | TanStack Query hooks | Universal — works on both platforms without changes |
| `@blueprint/validators` | Zod schemas | Universal — no platform-specific APIs |
| `@blueprint/types` | TypeScript types | Universal — type-only, no runtime |
| `@blueprint/utils` | `cn()`, format helpers | Works with NativeWind className strings |

Metro resolves `.native.ts` files over `.ts` automatically. No manual switching required.

## Dev Workflow

Choose the right client based on what you are building:

```
Does the feature require native modules?
(RevenueCat, push notifications, custom secure-store config, camera, biometrics)

  NO  → Expo Go
          pnpm --filter @blueprint/mobile start
          Scan QR with Expo Go app. Zero native setup.
          Use for: all JS/TS logic, UI iteration, NativeWind, navigation.

  YES → Dev Client
          eas build --platform ios --profile preview  (first time)
          pnpm --filter @blueprint/mobile start
          Open with the installed dev client build.
          Use for: custom native code, bridged native modules.
```

Default: start with Expo Go, switch to Dev Client when native modules are required.

## EAS Build Profiles

Defined in `eas.json`. These are stubs — no real Expo account is configured for the boilerplate template.

| Profile | Purpose |
|---------|---------|
| `preview` | Internal testing, ad-hoc distribution |
| `staging` | Pre-production validation |
| `production` | App Store / Play Store submission |

## Key Differences from Web

| Concern | Web (`apps/web`) | Mobile (`apps/mobile`) |
|---------|-----------------|----------------------|
| Session management | `proxy.ts` + HTTP cookies | `onAuthStateChange()` context provider |
| Token storage | Supabase SSR cookie adapter | expo-secure-store via `@blueprint/db` |
| Server APIs | `cookies()`, `headers()`, Server Actions | Not available — no server runtime |
| Server Components | Yes | No — all components are client components |
| Env prefix | `NEXT_PUBLIC_*` | `EXPO_PUBLIC_*` |
| Routing | Next.js App Router file conventions | Expo Router file conventions |
| Styling engine | Tailwind CSS v4 | NativeWind (Tailwind CSS v3) |

## Environment variables (shared Supabase project)

Web and mobile use **the same Supabase project URL and publishable (anon) key**, stored in **separate** files because Next.js and Expo each load env from their app directory:

- `apps/web/.env.local` → `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `apps/mobile/.env.local` → `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

After updating web keys, run **`pnpm sync-env:mobile`** at the repo root to rewrite the mobile file from web (see `scripts/sync-mobile-env.mjs`).

**Local API on a physical device:** `http://127.0.0.1:54321` does not reach the host from a phone. Use the computer’s **LAN IP** in both env files for device testing, or use hosted Supabase. Simulators on the same machine can keep `127.0.0.1`.

❌ Never import `next/headers`, `next/cookies`, or `"use server"` in `apps/mobile/` or `packages/`.
❌ Never use `localStorage` — use expo-secure-store via `@blueprint/db`.
