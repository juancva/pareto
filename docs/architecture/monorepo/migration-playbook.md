---
TITLE: Monorepo Migration Playbook
AI_CONTEXT: Step-by-step replicable guide for converting a single-package Next.js + Supabase project to Turborepo monorepo. Used by AI agents to migrate other projects (e.g., findmyhome). Read fully before starting migration.
DEPENDENCIES:
  - docs/architecture/monorepo/shared-code-inventory.md
  - docs/architecture/monorepo/web-only-inventory.md
  - docs/decisions/0051-monorepo-turborepo-pnpm-workspaces.md
TECH: [nextjs, supabase, turborepo]
---

# Monorepo Migration Playbook

Replicable guide for converting any Next.js + Supabase single-package project into a Turborepo monorepo with shared packages. Tested on Blueprint (2026-04-07).

## Pre-conditions

- Project uses pnpm
- Project uses Next.js 15+ with App Router
- Project uses Supabase (auth, DB)
- TypeScript strict mode

## Phase 1: Structural Migration (~30 min)

### 1A: Root scaffold

```bash
# 1. Workspace definition
cat > pnpm-workspace.yaml << 'EOF'
packages:
  - "apps/*"
  - "packages/*"
EOF

# 2. turbo.json
cat > turbo.json << 'EOF'
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": { "dependsOn": ["^build"], "outputs": [".next/**", "dist/**"] },
    "dev": { "cache": false, "persistent": true },
    "lint": {},
    "test": { "dependsOn": ["^build"] },
    "typecheck": { "dependsOn": ["^build"] }
  }
}
EOF

# 3. Root package.json (devDeps only)
# Keep: turbo, husky, lint-staged (if used)
# Move everything else to apps/web/package.json
```

### 1B: Move web to apps/web/

```bash
mkdir -p apps/web

# Move with git mv (preserves history)
git mv app apps/web/app
git mv components apps/web/components
git mv hooks apps/web/hooks
git mv lib apps/web/lib
git mv public apps/web/public
git mv types apps/web/types
git mv features apps/web/features        # if exists
git mv tests apps/web/tests              # if exists
git mv __tests__ apps/web/__tests__      # if exists
git mv proxy.ts apps/web/proxy.ts
git mv next.config.ts apps/web/next.config.ts
git mv next-env.d.ts apps/web/next-env.d.ts
git mv tsconfig.json apps/web/tsconfig.json
git mv eslint.config.mjs apps/web/eslint.config.mjs
git mv postcss.config.mjs apps/web/postcss.config.mjs
git mv components.json apps/web/components.json
git mv vitest.config.ts apps/web/vitest.config.ts    # if exists
git mv vitest.setup.ts apps/web/vitest.setup.ts      # if exists
git mv .env.local apps/web/.env.local
git mv .env.example apps/web/.env.example             # each app owns its own (ADR-0063)

# Create apps/web/package.json
# name: @{scope}/web
# Move ALL deps/devDeps from root package.json here
```

**Stays at root:** supabase/, agent-os/, docs/, .claude/, .cursor/, .github/, .husky/, scripts/, CLAUDE.md, MEMORY.md, README.md, CHANGELOG.md, .gitignore, .prettierrc

**Delete (not moved):** .next/, node_modules/, tsconfig.tsbuildinfo, .DS_Store

### 1C: Verify

```bash
pnpm install
pnpm --filter @{scope}/web build
pnpm --filter @{scope}/web lint
pnpm --filter @{scope}/web dev  # manual check: starts OK
```

### 1D: Tooling updates

- `.husky/pre-commit`: change lint-staged to `pnpm --filter @{scope}/web exec lint-staged`
- `scripts/dev-start.sh`: update paths to `apps/web/.env.local`, use `--filter` for dev
- `.worktreeinclude`: update to `apps/web/.env.local`
- `next.config.ts`: add `turbopack.root: "../.."` if Turbopack warns about workspace root

## Phase 2: Package Extraction (~1 hour)

Create packages in dependency order (no circular deps):

### Dependency graph (one-way)

```
config  <- no deps
types   <- no deps
validators <- types
utils   <- (clsx, tailwind-merge)
db      <- types, config
hooks   <- db, types, utils
```

### 2A: packages/config

```
packages/config/
  package.json          # @{scope}/config
  typescript/base.json  # strict base tsconfig
  typescript/react.json # extends base, adds JSX + dom
  tailwind/tokens.ts    # design token SSoT (extract from globals.css)
```

### 2B: packages/types

Move with `git mv`:
- `types/database.types.ts` (Supabase generated)
- `lib/types/*.ts` (DTO types)
- `lib/auth/types.ts` (TS interfaces only, NOT Zod schemas)
- `lib/logging/types.ts`

### 2C: packages/validators

Move Zod schemas only:
- `lib/auth/password-schemas.ts`
- Any shared form validation schemas

### 2D: packages/utils

Move pure utilities (no framework deps):
- `lib/utils.ts` (cn function)
- `lib/utils/initials.ts`, `format-*.ts`, `sanitize.ts`

### 2E: packages/db (CRITICAL)

Platform-resolved Supabase client:
- `src/client.web.ts`: browser client (from @supabase/ssr)
- `src/client.native.ts`: stub until mobile exists (expo-secure-store)
- `src/client.ts`: shared types
- `src/errors.ts`: error mapping (no observability deps)

package.json exports field:
```json
{
  ".": {
    "react-native": "./src/client.native.ts",
    "browser": "./src/client.web.ts",
    "default": "./src/client.web.ts"
  },
  "./errors": "./src/errors.ts"
}
```

**DO NOT move:** server.ts, proxy.ts, service.ts (Next.js SSR-only, stays in apps/web/)

### 2F: packages/hooks

Move client-side hooks only. Leave hooks that import:
- Server Actions (`"use server"`)
- `next/headers`, `cookies()`
- PostHog/observability directly
- Web-only APIs (culori, browser-image-compression)

Swap imports in each moved hook: `@/lib/supabase/client` to `@{scope}/db`

### 2G: Update apps/web imports

Global find-replace:
```
@/lib/hooks/use-X      -> @{scope}/hooks
@/types/database.types -> @{scope}/types
@/lib/auth/types       -> @{scope}/types
@/lib/auth/password-*  -> @{scope}/validators
@/lib/utils            -> @{scope}/utils
@/lib/supabase/client  -> @{scope}/db
@/lib/supabase/errors  -> @{scope}/db/errors
```

Add workspace deps to apps/web/package.json: `"@{scope}/hooks": "workspace:*"`, etc.

### Per-package tsconfig.json

Every package needs:
```json
{
  "extends": "../config/typescript/base.json",
  "compilerOptions": { "outDir": "./dist" },
  "include": ["src/**/*.ts"]
}
```
React packages use `../config/typescript/react.json` instead.

## Verification checklist

After each phase:
- [ ] `pnpm install` succeeds
- [ ] `pnpm --filter @{scope}/web build` succeeds
- [ ] `pnpm --filter @{scope}/web lint` has 0 new errors
- [ ] Tests: same pass count as before migration
- [ ] Dev server starts and loads correctly

## Common gotchas

1. **tsconfig extends**: TS doesn't resolve package.json exports for `extends`. Use relative paths (`../config/typescript/base.json`).
2. **Turbopack workspace root**: Next.js warns if turbopack.root doesn't point to monorepo root. Add `turbopack: { root: "../.." }` to next.config.ts.
3. **lint-staged in monorepo**: must be scoped to the web package via `--filter`.
4. **supabase gen types output**: update script to output to `packages/types/src/database.types.ts`.
5. **.env.local**: stays per-app (apps/web/.env.local, apps/mobile/.env.local). No root .env.local.
6. **Hooks with Server Actions**: cannot move to packages/ (Next.js-only). Leave in apps/web/.
7. **errors.ts observability**: use console.error in packages/ (portable). Apps layer PostHog/Sentry on top.

## Phase 3: Mobile App Bootstrap (~45 min)

Adds `apps/mobile/` with Expo, Supabase auth (expo-secure-store), NativeWind, and TanStack Query. All `@{scope}/*` packages resolve via Metro.

### Prerequisites

- EAS CLI installed globally: `npm install -g eas-cli`
- No Expo account needed at template time (each fork creates its own)

### 3A: Expo scaffold

```bash
pnpm create expo-app --template default@sdk-55 apps/mobile
```

Then adapt:
1. Rename package to `@{scope}/mobile` in `package.json`
2. Add workspace deps: `@{scope}/config`, `@{scope}/db`, `@{scope}/hooks`, `@{scope}/types`, `@{scope}/utils`, `@{scope}/validators`
3. Add deps: `@supabase/supabase-js`, `@tanstack/react-query`, `expo-secure-store`, `expo-auth-session`, `nativewind`, `tailwindcss` (v3, not v4)
4. Remove example files: `src/components/`, `src/constants/`, `src/hooks/`, `.vscode/`, `scripts/`
5. Update `app.json`: name, slug, scheme (`{project}://`), owner (placeholder), bundleIdentifier, package
6. Restructure routes: `src/app/(auth)/` (login, sign-up) + `src/app/(app)/` (tabs: home, account)

### 3B: Metro monorepo config

Create `metro.config.js`:
```js
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");
const path = require("path");

const config = getDefaultConfig(__dirname);
config.resolver.unstable_enablePackageExports = true; // CRITICAL for @{scope}/db
const monorepoRoot = path.resolve(__dirname, "../..");
config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(__dirname, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];
module.exports = withNativeWind(config, { input: "./src/global.css" });
```

### 3C: NativeWind v4 setup

1. `babel.config.js`: presets `["babel-preset-expo", { jsxImportSource: "nativewind" }]` + `"nativewind/babel"`
2. `tailwind.config.ts`: import tokens from `@{scope}/config/tailwind/tokens`, use `nativewind/preset`
3. `src/global.css`: standard `@tailwind base/components/utilities`
4. `nativewind-env.d.ts`: `/// <reference types="nativewind/types" />`
5. Add `nativewind-env.d.ts` to `tsconfig.json` include array

### 3D: Supabase auth on mobile

Replace `packages/db/src/client.native.ts` stub with real implementation:
- `ExpoSecureStoreAdapter` wrapping `expo-secure-store` with try/catch per method (Keychain can fail on locked device or Android work profiles; return null on failure, never crash)
- Singleton pattern (safe on mobile, no Fluid Compute)
- `detectSessionInUrl: false` (deep linking handles OAuth)
- `autoRefreshToken: true`, `persistSession: true`

Create `src/lib/auth-context.tsx`:
- `createContext<AuthContextValue | null>(null)` (NOT a default object; the null check in `useAuth()` must actually work)
- `AuthProvider` with `onAuthStateChange` driving session state
- `getSession()` MUST have `.catch(() => setSession(null)).finally(() => setIsLoading(false))` (without catch, a corrupt SecureStore hangs the app on splash forever)
- `AppState` listener: `startAutoRefresh()` on active, `stopAutoRefresh()` on background. Gate on `session !== null` (no refresh when not signed in)
- `signOut` wrapped in try/catch with `Alert.alert` on failure (network offline)
- Do NOT export the raw `supabase` client; consumers use `createClient()` from `@{scope}/db`
- `AuthGate` in root layout: `if (isLoading) return null` (prevents flash of wrong route), then redirect logic, then `SplashScreen.hideAsync()`

### 3E: TanStack Query

Create `src/lib/query-client.ts` importing `CACHE_TIERS` from `@{scope}/hooks` (SSoT; never hardcode cache durations).
Set `refetchOnWindowFocus: false` (mobile uses AppState, not window focus).
Wrap root layout with `QueryClientProvider`.

### 3F: EAS configuration

Create `eas.json` with 3 profiles: `development` (dev client, internal, simulator), `preview` (internal distribution), `production` (store builds).
No real Expo account needed. app.json `owner` is a placeholder.

### 3G: Environment

Create `.env.example` with `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
Create `src/lib/env.ts` with Zod validation (not t3-env, which is Next.js-only).
Add `import "@/lib/env"` as side-effect import in `_layout.tsx` so validation runs at startup (without this, env.ts is dead code).
Add `zod` to `apps/mobile/package.json` dependencies (transitive from `@{scope}/validators` is not enough for strict/EAS installs).

### Verification

```bash
pnpm install
pnpm --filter @{scope}/web build      # Web still works
cd apps/mobile && npx tsc --noEmit     # Zero TS errors
npx expo export --platform ios         # Metro bundles successfully
```

### Phase 3 gotchas

1. **NativeWind v4 requires Tailwind CSS v3** (not v4). The web app uses TW4; mobile uses TW3 via a separate `tailwind.config.ts`. This is expected and documented by NativeWind.
2. **`unstable_enablePackageExports`** is required in metro.config.js for `@{scope}/db` platform resolution to work. Without it, Metro ignores the `exports` field and `client.native.ts` is never resolved.
3. **`expo export --platform web`** resolves `@{scope}/db` to `client.web.ts` (browser condition), not `client.native.ts`. Only iOS/Android exports use the `react-native` condition. This is correct behavior.
4. **NativeWind className types**: TypeScript does not recognize `className` on RN components until `nativewind-env.d.ts` is included in tsconfig.json.
5. **SDK version**: Plan said SDK 53, but SDK 55 was latest stable at execution time. Always use the latest stable SDK when bootstrapping a template.
6. **expo-secure-store vs AsyncStorage**: use expo-secure-store for auth tokens (encrypted on device). AsyncStorage is unencrypted and inappropriate for session tokens.
7. **Singleton client on mobile**: safe because there is no Fluid Compute (request-level isolation). Web must create a new client per request; mobile reuses one.
8. **No `"use client"` on mobile**: Expo has no RSC/SSR split. All components are client components by default. Do not add `"use client"` directives.
9. **`getSession()` needs error handling**: without `.catch()`, a corrupt SecureStore or unreachable Supabase URL leaves `isLoading=true` forever (stuck splash screen). Always add `.catch(() => setSession(null)).finally(() => setIsLoading(false))`.
10. **`createContext` default must be null**: using a default object `{ session: null, isLoading: true, signOut: async () => {} }` makes the `useAuth()` null guard dead code. Use `createContext<T | null>(null)`.
11. **Tab bar colors from tokens**: import `tokens` from `@{scope}/config/tailwind/tokens` for `tabBarActiveTintColor`. `app.json` colors are static JSON (cannot use tokens); document in `_fork_checklist`.
12. **`zod` must be a direct dependency**: `env.ts` imports zod directly; getting it transitively via `@{scope}/validators` works with hoisting but breaks in strict/EAS builds.
13. **Remove `@react-native-async-storage/async-storage`** from `packages/db` peer deps after replacing the stub with expo-secure-store. Stale peer deps confuse fork maintainers.

## Phase 4: Universal UI Primitives (~20 min)

### Overview

Each platform owns its UI primitive layer independently:
- **Mobile:** `apps/mobile/src/components/ui/` (react-native-reusables, shadcn philosophy)
- **Web:** `apps/web/components/ui/` (shadcn/ui)
- **No `packages/ui`:** A shared UI package would require bridging React DOM and React Native renderers. Each platform uses its own primitives; shared _logic_ lives in `packages/hooks` and `packages/validators`.

### 4A: Install react-native-reusables

The CLI `@react-native-reusables/cli` is the install mechanism (mirrors `npx shadcn@latest add`). It fetches components from a live registry at `https://reactnativereusables.com/r/nativewind/{component}.json`.

**Caveat:** The CLI uses an interactive terminal UI (Ink/clack) that does not accept piped stdin. If the CLI is non-interactive (CI, scripts, or missing `components.json`), fetch registry JSON directly via Node.js:

```bash
# Interactive CLI (preferred in local dev):
npx @react-native-reusables/cli@latest add --styling-library nativewind \
  --path src/components/ui \
  button text input card avatar badge separator skeleton progress

# Non-interactive fallback (scripts/CI):
node -e "
const https = require('https');
const fs = require('fs');
const path = require('path');
const components = ['button', 'text', 'input', 'card', 'avatar', 'badge', 'separator', 'skeleton', 'progress'];
const outputDir = 'src/components/ui';
fs.mkdirSync(outputDir, { recursive: true });
async function fetch(comp) {
  return new Promise((resolve) => {
    https.get('https://reactnativereusables.com/r/nativewind/' + comp + '.json', (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => { resolve(JSON.parse(d)); });
    });
  });
}
(async () => {
  for (const comp of components) {
    const data = await fetch(comp);
    for (const file of (data.files || [])) {
      fs.writeFileSync(path.join(outputDir, path.basename(file.path)), file.content);
    }
  }
})();
"
```

After fetching, fix registry import paths (the CLI uses absolute registry paths; replace with project aliases):

```bash
# Fix @/registry/nativewind/... paths to project aliases
sed -i 's|@/registry/nativewind/components/ui/|@/components/ui/|g' src/components/ui/*.tsx
sed -i 's|@/registry/nativewind/lib/|@/lib/|g' src/components/ui/*.tsx
```

**npm dependencies** (install after fetching component files):

```bash
pnpm --filter @{scope}/mobile add \
  @rn-primitives/slot \
  @rn-primitives/avatar \
  @rn-primitives/separator \
  @rn-primitives/progress \
  class-variance-authority \
  clsx \
  tailwind-merge
```

**Create `src/lib/utils.ts`** (required by all components):

```ts
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

### 4B: Design token validation

The mobile `tailwind.config.ts` must map all 31 semantic keys from `packages/config/tailwind/tokens.ts`. Blueprint ships with all keys mapped. When forking, verify coverage:

```bash
# Count keys in tokens.ts
grep -c '^\s\+[a-z]' packages/config/tailwind/tokens.ts

# Compare against tailwind.config.ts color keys
grep -c 'tokens.light\.' apps/mobile/tailwind.config.ts
```

**Complete token groups** (31 semantic keys in `tokens.light`):
- Base: `background`, `foreground`
- Card: `card`, `cardForeground`
- Popover: `popover`, `popoverForeground`
- Primary: `primary`, `primaryForeground`
- Secondary: `secondary`, `secondaryForeground`
- Muted: `muted`, `mutedForeground`
- Accent: `accent`, `accentForeground`
- Destructive: `destructive`, `destructiveForeground`
- Success: `success`, `successForeground`
- Warning: `warning`, `warningForeground`
- Singles: `border`, `input`, `ring`
- Charts: `chart1`, `chart2`, `chart3`, `chart4`, `chart5`
- Sidebar: `sidebar`, `sidebarForeground`, `sidebarPrimary`, `sidebarPrimaryForeground`, `sidebarAccent`, `sidebarAccentForeground`, `sidebarBorder`, `sidebarRing`

**Token drift check:** Compare `packages/config/tailwind/tokens.ts` key names against `apps/web/app/globals.css` custom properties. Any CSS var in globals.css with no matching key in tokens.ts is token drift. Fix by adding to tokens.ts and both tailwind configs.

### Phase 4 gotchas

1. **CLI interactive only:** `@react-native-reusables/cli` uses a terminal UI that ignores piped stdin. Use the Node.js fallback for scripted installs.
2. **Registry import paths:** Components fetched from the registry use absolute `@/registry/nativewind/` paths. Always run the sed fix before committing.
3. **`components.json` format:** The RNR CLI validates `components.json` against a different schema than shadcn/ui. The CLI will prompt to rewrite it on first run; answer `y`. The resulting file includes `"styling"`, `"rsc"`, `"tsx"`, and `"aliases"` fields.
4. **`react-native-reanimated` already in Expo template:** Do not re-install; it ships with Expo SDK 55 at a version pinned to the SDK. Adding it again via pnpm will either no-op (same version) or introduce a conflict.
5. **NativeWind CSS custom properties:** Mobile does not use CSS custom properties for color (no browser). All tokens are resolved at build time via `tailwind.config.ts`. The `--color-*` vars in `apps/web/app/globals.css` are Tailwind v4 theme vars (web-only) and have no mobile equivalent.
6. **Sidebar tokens on mobile:** Include `sidebar-*` tokens in `tailwind.config.ts` even if the mobile app uses a Tab bar instead of a sidebar. The tokens ensure NativeWind can resolve any component that references `bg-sidebar` (e.g., a drawer menu).

### Verification

```bash
cd apps/mobile && npx tsc --noEmit     # Zero new TS errors
npx expo export --platform ios         # Metro bundles successfully
ls src/components/ui/                  # 9 component files present
```

## Phase 5: Native Auth (~60 min)

Replaces placeholder auth screens with production email/password + OAuth flows and real profile management. Reuses shared `@blueprint/db`, `@blueprint/validators`, and `@blueprint/hooks` contracts unchanged.

### What ships

1. **Email/password forms** via plain `useState` + `schema.safeParse()` from `@blueprint/validators` (loginSchema, signUpSchema, forgotPasswordSchema, updatePasswordSchema). No `react-hook-form` (avoided to skip an extra dep).
2. **Form primitives** (`src/components/forms/`): `FormField`, `FormInput`, `FormError`. Margin-free; parent composes via `flex flex-col gap-*`.
3. **OAuth PKCE (Apple + GitHub)** via `expo-crypto` (S256 code challenge) + `expo-web-browser` (`openAuthSessionAsync`). State generated locally, validated on return, code exchanged via `supabase.auth.exchangeCodeForSession`. Never logs tokens, code, or verifier.
4. **Profile management** (`(app)/account.tsx`): real form backed by `useProfile` + `useUpdateProfile` from `@blueprint/hooks`. Same `get_my_profile` / `update_my_profile` RPCs the web app uses.
5. **Avatar upload** (`src/lib/storage/avatar.native.ts`): `expo-image-picker` -> Supabase Storage `avatars` bucket at `{userId}/avatar.{ext}`. RLS shipped in earlier migrations.
6. **Observability shim** (`src/lib/observability/index.ts`): console-backed `reportError` + `trackEvent`. Phase 6 swaps for `posthog-react-native` without touching callers.

### Deps added

```bash
npx expo install expo-crypto expo-image-picker
```

### Deep links

Scheme `blueprint://` already declared in `app.json`. Password reset uses `Linking.createURL("/update-password")`, OAuth callback uses `Linking.createURL("/auth/callback")`. A `(auth)/auth/callback.tsx` route exists as a cold-start fallback.

### Phase 5 gotchas

1. **`react-hook-form` not installed:** Plain `useState` + Zod `safeParse` is simpler and avoids an extra dep. Only adopt RHF if forms grow past 5-6 fields with complex conditional logic.
2. **No colocated tests:** Jest + RNTL setup was deferred (React 19 peer risk with `jest-expo` in SDK 55). Blocker documented in `apps/mobile/jest.config.js.TODO.md`. Validators + hooks still covered by Vitest; auth screens are uncovered until follow-up.
3. **OAuth state generation:** `expo-crypto.getRandomBytes(16)` is sufficient for CSRF state. The `verifier` is 32 bytes base64url-encoded.
4. **Avatar cache busting:** Supabase public URLs are permanently cached by CDN. Append `?t=${Date.now()}` so the new image shows immediately after upload.
5. **Next.js validator false positives:** The PostToolUse hook flags "use client" directive suggestions on `app/**/*.tsx`. Ignore for Expo; React Native has no RSC boundary.
6. **AppState refresh:** Already wired in `src/lib/auth-context.tsx` from Wave 2. No additional work needed in Phase 5.

### Phase 5 critical gotchas (iter-1 + iter-2 fixes)

These were caught during two review iterations after Phase 5 shipped and are mandatory knowledge for any fork.

7. **Do NOT generate the PKCE verifier manually.** An early draft called `expo-crypto.getRandomBytes(32)` and did a manual base64url encode for the OAuth `code_verifier`. This is wrong: `supabase-js` owns the PKCE verifier internally when you call `supabase.auth.signInWithOAuth({ ... })`. The correct pattern is to call `signInWithOAuth` to get the `url` and let the SDK manage the verifier; you only need to supply a `codeChallenge` and `codeChallengeMethod: 'S256'` if you are using a completely custom OAuth flow (not using the Supabase JS SDK). For Blueprint's flow, do not pass `codeVerifier` to `exchangeCodeForSession`; the SDK retrieves it from the session store.

8. **PASSWORD_RECOVERY event race guard.** When the app deep-links back from a password-reset email, the `onAuthStateChange` listener may fire `PASSWORD_RECOVERY` before `getSession()` completes in `AuthProvider`. Without a mount-time guard, users land on `update-password` but the session is momentarily null, causing a premature redirect to login. Fix: in `update-password.tsx`, call `supabase.auth.getSession()` on mount and check for `session.user` before relying on `onAuthStateChange`. Only redirect when both are confirmed absent.

9. **Hermes does not support `blob()` on `fetch` responses.** The avatar upload originally used `const blob = await (await fetch(fileUri)).blob()`. This crashes on Android with Hermes JS engine. Use the `FormData` pattern instead: `formData.append('file', { uri: fileUri, name: 'avatar.jpg', type: 'image/jpeg' } as any)`. React Native's `fetch` understands this object shape and converts it correctly. The `as any` cast is required because TypeScript's `FormData.append` expects a `Blob`, but React Native's runtime accepts the `{uri, name, type}` object.

10. **OAuth code may arrive in the URL fragment for some providers (GitHub).** After `openAuthSessionAsync` resolves, parse both `result.url` query params and fragment. GitHub's OAuth PKCE callback may put `code` in the hash fragment depending on the registered redirect URI and Supabase project settings. Safe pattern: parse with `new URL(result.url)`, then check `searchParams.get('code') ?? new URLSearchParams(url.hash.slice(1)).get('code')`.

11. **Stable avatar filename prevents RLS path-ownership drift.** The original upload used a timestamp filename (`{userId}/avatar-${Date.now()}.jpg`). RLS policies on `storage.objects` use `(storage.foldername(name))[1]` to check ownership. A new filename on every upload leaves orphaned objects that the user technically still owns but that accumulate. Use a stable filename (`{userId}/avatar.jpg`) and pass `upsert: true` to the Storage upload. The cache-bust is handled by appending `?t=${Date.now()}` to the display URL, not by changing the file path.

12. **Invalidate other sessions after password change.** Calling `supabase.auth.updateUser({ password })` changes the password but does not revoke other active sessions (JWTs are stateless). Call `supabase.auth.signOut({ scope: 'others' })` immediately after a successful password change to kick all other devices. Wrap both calls in separate try/catch so a signOut failure does not mask a successful password update.

13. **Separate try/catch for avatar upload vs. profile save.** An early version wrapped the image-picker result, the Storage upload, and the profile `update_my_profile` RPC call in a single try/catch. A Storage 413 (file too large) would then suppress the profile name save. Split into two independent try/catch blocks: one for `uploadAvatar()` (avatar-specific error toast on failure, non-blocking) and one for `updateProfile()` (profile error toast). This way the user can save their name even if avatar upload fails.
## Phase 6: Push Notifications (Wave 3)

Adds cross-platform push notifications: Supabase-backed token registry, audit-first notifications table, Expo Push batching via edge function, and a mobile bell + list screen.

### Backend (`supabase/migrations/20260409004028_push_notifications.sql`)

- `push_tokens` (uuid pk, `user_id`, `token`, `platform`, `device_id`, `last_seen_at`, audit fields, unique `(user_id, token)`)
- `notification_type` enum (`info`, `success`, `warning`, `error`, `system`) and `notifications` table (bigint id, `user_id`, `title`, `body`, `type`, `is_read`, `read_at`, `metadata`, `created_at`)
- Indexes: `push_tokens(user_id)`, `push_tokens(token)`, `notifications(user_id, is_read)`, `notifications(user_id, created_at desc)`
- Trigger: reuses `set_updated_at()` on `push_tokens`
- RLS (INSERT/UPDATE parity): owner-only for `push_tokens` (all CRUD); owner SELECT/UPDATE for `notifications`; NO DELETE, NO INSERT for authenticated (service_role only)
- RPCs (all SECURITY DEFINER, flat snake_case envelopes, REVOKE FROM PUBLIC): `register_push_token`, `get_my_notifications`, `get_unread_notification_count`, `mark_notification_read`, `mark_all_notifications_read`, `bulk_insert_notifications` (service_role), `get_push_tokens_for_users` (service_role), `delete_stale_push_tokens` (service_role)
- **Contract note:** the hook `packages/hooks/src/use-notifications.ts` is the frozen source of truth. `get_my_notifications` returns the envelope as top-level keys (`data`, `total`, `page`, `page_size`, `total_pages`), NOT wrapped in `{ data, error }`. Unread count lives in a separate scalar RPC.

### Edge Function (`supabase/functions/send-push/index.ts`)

- Service-role only (reject user JWTs). Payload `{ user_ids, title, body?, type? }`.
- Inserts `notifications` rows FIRST (audit trail survives send failures).
- Reads `push_tokens` for the targeted users, batches to `https://exp.host/--/api/v2/push/send` in chunks of 100.
- Handles `DeviceNotRegistered` by deleting the stale token row.
- Logs via `log_audit_event` (`push_notification_sent`) on success; `console.error` + best-effort `log_error` on failure.

### Mobile wiring (`apps/mobile/`)

- Deps: `expo-notifications`, `expo-device` (additive via `npx expo install`)
- `src/lib/notifications/handler.ts`: foreground `setNotificationHandler` config
- `src/lib/notifications/register.ts`: `registerForPushNotificationsAsync()` + `usePushRegistration()` hook (mount + `AppState` resume, errors via `reportError`)
- `src/components/notification-bell.tsx`: bell icon + unread badge, wired to `useUnreadCount()`
- `src/app/(app)/notifications.tsx`: FlatList screen using `useNotifications()`, tap marks read via `useMarkRead()`, header "Mark all read" via `useMarkAllRead()`, registered with `href: null` so it is reachable only via bell / deep link
- `src/app/(app)/_layout.tsx`: mounts `<NotificationBell />` in header right, calls `usePushRegistration()`, installs `Notifications.addNotificationResponseReceivedListener` for deep-link routing through `metadata.route`
- Runtime: **Dev Client mandatory** (APNs / FCM registration requires native modules)

### Phase 6 gotchas

1. **Hook contract is frozen.** Do not rename RPCs or nest envelopes. The hook expects `get_my_notifications` with top-level `data`/`total`/`page`/`page_size`/`total_pages`.
2. **`notifications` table already existed** in earlier migrations. Phase 6A ADDED the enum + `push_tokens` and DROPPED/CREATED the notification RPCs to upgrade return types from `void` to `json`.
3. **Service-role bypass in edge function:** `supabase.from()` is acceptable in `send-push` because the caller is trusted server-to-server and bypasses RLS. Application code (including other edge functions) must still prefer RPCs.
4. **INSERT `notifications` FIRST, then send.** This preserves the audit trail even if Expo Push fails or the process crashes mid-batch.
5. **`DeviceNotRegistered` cleanup** must delete by `token` (not `user_id`) so a user with multiple devices only loses the stale one.
6. **`notifications` screen route hidden from tabs:** use `<Tabs.Screen name="notifications" options={{ href: null }} />` so Expo Router recognizes the file while keeping it off the tab bar.
7. **findmyhome scope-mapping collision warning:** if findmyhome already has a `notifications` table or RPCs of the same name, resolve the collision by namespacing the Blueprint tables (e.g., `blueprint_notifications`) or by merging the schemas before porting. Verify before running the migration against a findmyhome database.

### Verification

```bash
pnpm --filter @blueprint/mobile typecheck   # 0 errors
pnpm --filter @blueprint/mobile lint        # 0 warnings
pnpm --filter @blueprint/validators test    # 56 passing
pnpm lint                                   # web + mobile turbo lint
supabase db reset --local                   # Phase 6 migration applies clean
supabase db lint --local --level warning    # Zero new warnings
supabase functions serve send-push          # Smoke test edge function
```

Phase 6 manual: register a token from a Dev Client build, invoke `send-push` with `{ user_ids: [uid], title, body }`, verify (a) notification delivered, (b) row appears in `notifications`, (c) `useUnreadCount()` updates in realtime.

### findmyhome scope mapping

9. **Phase 5 (Native Auth):** No provider-specific config beyond renaming scheme (`findmyhome://`) in `app.json` and redirect URLs. OAuth providers (Apple, GitHub) must be enabled in the findmyhome Supabase project and redirect URLs registered as `findmyhome://auth/callback`. The `avatars` bucket must exist with the same RLS policies.

**findmyhome substitution points for Phase 5:**
- `avatars` bucket name: Blueprint uses `avatars`. Confirm findmyhome Supabase project uses the same name; if renamed, update `src/lib/storage/avatar.native.ts` bucket reference.
- Profile hooks: Blueprint uses `useProfile` + `useUpdateProfile` from `@blueprint/hooks` backed by `get_my_profile` / `update_my_profile` RPCs. findmyhome may use different hook names or a different profile RPC shape. Verify before wiring `(app)/account.tsx`.
- Avatar stable filename path: Blueprint stores at `{userId}/avatar.{ext}`. findmyhome RLS `storage.objects` policies must allow the same path pattern. Check the `foldername` expression in both projects' RLS INSERT/UPDATE policies.
- `friendlyAuthError` map (`src/lib/auth/error-messages.ts`): error codes are Supabase-generic, but any custom auth error messages may differ per project. Review and adapt.

## Scope mapping for findmyhome

Replace `@blueprint/*` with `@findmyhome/*` (or `@pko/*` for shared scope).
Standards, skills, agents, and rules are user-scope: no need to recreate.

### Checklist

1. Global find-replace `@blueprint/` to `@findmyhome/` in all `package.json`, imports, and tsconfig paths
2. `app.json`: change `name`, `slug`, `scheme`, `owner`, `bundleIdentifier`, `package`, brand color (`#208AEF`)
3. `eas.json`: no changes needed (profile structure is generic)
4. `.env.example` and `.env.local`: update `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to findmyhome's Supabase project
5. `metro.config.js`: no changes needed (resolves `@{scope}/db` via package.json exports)
6. `tailwind.config.ts` (mobile): import tokens from `@findmyhome/config/tailwind/tokens`
7. `packages/db/src/client.native.ts`: error messages say `[blueprint/db]`; replace with `[findmyhome/db]`
8. Tab bar: update `tabBarActiveTintColor` token if brand color differs

9. **Phase 4 (UI Primitives):** Run `npx @react-native-reusables/cli@latest add --styling-library nativewind --path src/components/ui button text input card avatar badge separator skeleton progress` from `apps/mobile/`. Fix `@/registry/nativewind/` import paths. Verify all 31 token keys are in `tailwind.config.ts`.

## Phase 8A: Package Tests

Adds Vitest test suites directly to shared packages. No `turbo.json` changes needed — the existing `"test"` task picks up any package that declares a `test` script.

### Vitest config per package

Each package gets its own `vitest.config.ts`. The environment depends on what the package does:

| Package | Environment | Why |
|---------|-------------|-----|
| `validators` | `node` | Pure Zod schema logic, no DOM |
| `hooks` | `jsdom` | React hooks need a simulated DOM via `@testing-library/react` |

**validators** (`packages/validators/vitest.config.ts`):
```ts
import { defineConfig } from "vitest/config";
export default defineConfig({ test: { globals: true, environment: "node" } });
```

**hooks** (`packages/hooks/vitest.config.ts`):
```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({ plugins: [react()], test: { globals: true, environment: "jsdom" } });
```

Add to each package's `package.json`:
```json
"scripts": { "test": "vitest run", "test:watch": "vitest" }
```

Add devDeps: `vitest` to both; `@vitejs/plugin-react`, `@testing-library/react`, `jsdom` to hooks only.

### Mocking Supabase client in hooks tests

Hooks import `createClient` from `@blueprint/db` and `toAppError` from `@blueprint/db/errors`. Both must be mocked at the module level using `vi.hoisted` + `vi.mock` so the mock is established before the hook import resolves:

```ts
const { mockRpc, mockToAppError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockToAppError: vi.fn((err: unknown) => new Error(String(err))),
}));

vi.mock("@blueprint/db", () => ({ createClient: vi.fn(() => ({ rpc: mockRpc })) }));
vi.mock("@blueprint/db/errors", () => ({ toAppError: mockToAppError, FALLBACK_MESSAGE: "..." }));
```

Import the hook *after* the `vi.mock` calls. Vitest hoists `vi.mock` regardless of position, but placing mocks before imports communicates intent clearly.

### test-utils.ts pattern for TanStack Query hooks

Every hook test needs a `QueryClientProvider` wrapper. Use a factory per test (not a shared singleton) to guarantee query cache isolation between tests:

```ts
function makeWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { Wrapper, queryClient };
}
```

`retry: false` is critical: without it, Vitest waits for React Query's default 3 retries on every error-path test, making the suite slow and flaky.

The shared `test-utils.ts` exports a `renderHookWithProviders` helper for simple cases. For tests that need to inspect the `queryClient` directly (e.g., verifying cache invalidation via `queryClient.getQueryData` or spying on `invalidateQueries`), use `makeWrapper()` inline so you have a reference to the client.

### How Turborepo picks up package tests automatically

The root `turbo.json` declares `"test": { "dependsOn": ["^build"] }`. Any package with a `"test"` script in its `package.json` is automatically included in `pnpm turbo test`. No `turbo.json` modification is needed when adding tests to a new package — just add the `test` script.

Run per-package during development:
```bash
pnpm --filter @blueprint/validators test
pnpm --filter @blueprint/hooks test
```

Run all packages in parallel via Turborepo (after merging `turbo.json` changes from the parallel worktree):
```bash
pnpm turbo test
```

### Phase 8A notes for findmyhome scope mapping

1. Replace `@blueprint/validators` and `@blueprint/hooks` with `@findmyhome/*` in mock paths inside test files
2. The `vi.mock("@blueprint/db", ...)` call must match the actual package name used in the hook source
3. `FALLBACK_MESSAGE` string in the mock should match whatever `@{scope}/db/errors` exports
4. `profileKeys.mine()` query key is defined in `packages/hooks/src/query-keys/profile.ts` — import it from the package, not from the source path, to catch any future key renames
5. `packages/hooks/package.json` ships `typecheck`, `test`, and `test:watch` scripts; the Turborepo `typecheck` and `test` tasks resolve the package without extra wiring. Mirror the same 3 scripts in any fork-renamed hooks package.

### Skills for mobile development

Use these skills when building mobile features after forking:
- `/react-native-best-practices`: performance measurement workflow (FPS, TTI, bundle, memory)
- `/native-data-fetching`: TanStack Query patterns for Expo (offline, optimistic, prefetch)
- `/building-native-ui`: NativeWind v4 patterns, platform-specific components, animations
- `/native-auth-flow`: Supabase auth on mobile (expo-secure-store, PKCE, deep linking)
- `/scaffold-native-screen`: generate new Expo Router screens with boilerplate

## Phase 7: CI/CD for Mobile (~20 min)

### 7A: GitHub Actions workflows

Three workflow files live under `.github/workflows/`. All use `pnpm/action-setup@v4` (resolves version from `packageManager` in root `package.json`) and `actions/setup-node@v4` with `node-version-file: '.nvmrc'`.

| File | Trigger | What it does |
|------|---------|--------------|
| `mobile-preview.yml` | Push to `dev` (narrowed paths: `apps/mobile/**`, `packages/db/**`, `packages/hooks/**`, `packages/types/**`, `packages/utils/**`, `packages/validators/**`, `packages/config/**`, `pnpm-lock.yaml`, the workflow file itself) | Runs `pnpm turbo typecheck --filter=@blueprint/mobile...` **unconditionally**, then (only if `EXPO_TOKEN` is present) runs `eas build --profile preview --platform all` |
| `mobile-production.yml` | Push to `main` (same narrowed paths) | Type-checks, builds production, then runs `eas submit --platform all`. Env `EXPO_APPLE_APP_SPECIFIC_PASSWORD` exposed to submit step for App Store Connect |
| `eas-update.yml` | `workflow_dispatch` only | Publishes an OTA JS bundle to the chosen channel (preview or production). Inputs passed via env vars, not interpolated into shell |

All 3 workflows declare:
- `permissions: contents: read` (least privilege)
- `concurrency:` guard (per-ref for builds, per-channel for OTA) with `cancel-in-progress: false`
- A `Check EXPO_TOKEN` step that either hard-fails (production / OTA) or gracefully skips EAS steps (preview) when the secret is missing
- Pinned `eas-version: 16.0.0` in `expo/expo-github-action@v8`

Security notes:
- `eas-update.yml` passes `workflow_dispatch` inputs via `env:` (UPDATE_CHANNEL, UPDATE_MESSAGE) to avoid shell-injection through user-supplied messages.
- Typecheck runs **before** the EXPO_TOKEN gate in `mobile-preview.yml` so branches without the secret (forks, first-time PRs) still get a type-safety signal.

**Why `eas-update` is manual-only:** Automatic JS-change detection requires `expo-fingerprint` to diff native vs JS layer changes. Until fingerprinting is wired in (deferred to Phase 9+), all OTA pushes are intentional human decisions. Accidental OTA updates to production are worse than a missed push.

#### Required GitHub Secrets

Add these in GitHub repo Settings > Secrets and variables > Actions:

| Secret | Where to get it | Used by |
|--------|----------------|---------|
| `EXPO_TOKEN` | expo.dev > Account Settings > Access Tokens | All 3 workflows |
| `EXPO_APPLE_ID` | Your Apple ID email (used for App Store Connect auth) | `mobile-production.yml` submit step only |

For Google Play submission, EAS reads credentials from the EAS project configuration (set up via `eas credentials`). No additional GitHub secret is needed beyond `EXPO_TOKEN`.

### 7B: Turborepo pipeline

`turbo.json` test tasks (`test`, `test:critical`, `test:pr`, `test:ci`, `test:all`) **do not** declare `"dependsOn": ["^build"]`. The packages we test (`@blueprint/validators`, `@blueprint/hooks`) are pure TS consumed via `exports: "./src/index.ts"` with no build step — coupling tests to upstream builds would only add latency. Add `^build` back only when a tested package gains a real build output.

No `@blueprint/mobile#test` override is needed: `apps/mobile` declares its own no-op `"test": "echo 'no mobile tests yet' && exit 0"` script which Turborepo picks up via the global `test` task. Remove both the script and this note when real Vitest + React Native Testing Library coverage lands (Phase 8B).

`apps/mobile/package.json` also declares `"typecheck": "tsc --noEmit"` so the Turborepo `typecheck` task resolves the mobile app without special-casing.

Root `package.json` gets two convenience scripts:

```json
"typecheck:mobile": "turbo run typecheck --filter=@blueprint/mobile",
"test:mobile": "turbo run test --filter=@blueprint/mobile"
```

### 7C: `.nvmrc`

Create `.nvmrc` at repo root with content `22` (Node.js LTS). GitHub Actions `setup-node@v4` with `node-version-file: '.nvmrc'` reads this to pin the Node version for all workflows. Update this file when upgrading the LTS baseline.

### Verification

```bash
# Verify turbo task graph resolves without errors (dry run, no build)
turbo run build --dry
```

### Phase 7 gotchas

1. **`working-directory: apps/mobile`**: EAS CLI must run from the Expo project root (where `app.json` lives), not the monorepo root. Add `working-directory: apps/mobile` to every `eas` step.
2. **`pnpm/action-setup@v4` reads `packageManager`**: No need to specify `version:` in the action config. pnpm reads the version from `"packageManager": "pnpm@x.y.z"` in root `package.json` automatically.
3. **OTA update security**: `workflow_dispatch` requires at least write access to the repository. Only collaborators can trigger it — it is not exposed to untrusted input.
4. **`eas submit` needs store credentials pre-configured**: Run `eas credentials` locally before the first production submit. The CI job will fail if credentials are not set up in the EAS project.

### Scope mapping for findmyhome

After forking, update the workflow files:

1. Replace `@blueprint/mobile` with `@findmyhome/mobile` (or the fork's scope) in all `--filter` flags inside the workflow `run:` steps.
2. Review the narrowed `paths:` trigger list — if the fork adds new mobile-consumed packages, append them so CI still fires on relevant diffs.
3. Keep the `permissions:`, `concurrency:`, `Check EXPO_TOKEN`, and pinned `eas-version` blocks as-is; they are generic hardening.
4. For `eas-update.yml`, keep the `UPDATE_CHANNEL` / `UPDATE_MESSAGE` env indirection — never inline `${{ inputs.* }}` into shell `run:` strings.
5. `turbo.json` test tasks must NOT re-introduce `"dependsOn": ["^build"]` unless the fork adds packages that emit real build outputs.
- `/eas-deploy`: EAS build and submit workflows

---

## Phase 8B/C: Mobile Testing Infrastructure

Added in Wave 3 (2026-04-09). Provides Jest + RNTL unit/component tests and Maestro E2E flows for `apps/mobile`.

### What was added

| Layer | Tool | Location |
|-------|------|----------|
| Unit/component tests | jest-expo + @testing-library/react-native | `apps/mobile/__tests__/` |
| Centralized mocks | Jest `__mocks__/` auto-resolution | `apps/mobile/__mocks__/` |
| E2E flows | Maestro YAML | `apps/mobile/e2e/` |
| CI workflow | GitHub Actions (nightly + manual) | `.github/workflows/mobile-e2e.yml` |

### Commands

```bash
# Unit/component tests
pnpm --filter @blueprint/mobile test          # Run all tests
pnpm --filter @blueprint/mobile test:watch    # Watch mode
pnpm --filter @blueprint/mobile test:ci       # CI mode with coverage

# Maestro E2E (requires Maestro CLI + running app)
curl -Ls "https://get.maestro.mobile.dev" | bash   # Install Maestro
maestro test apps/mobile/e2e/login.yaml             # Single flow
maestro test apps/mobile/e2e/                       # All flows
```

### Jest configuration

- Preset: `jest-expo/ios` (single-platform, avoids web project failures)
- Custom matchers: loaded via `setupFilesAfterFramework` (RNTL extend-expect)
- Module aliases: `@/*` resolves to `src/*`
- Transform allowlist: includes all RN ecosystem packages (@rn-primitives, nativewind, @blueprint/*)

### Centralized mocks (`__mocks__/`)

Each native module has one mock file (SSoT). Tests import normally; Jest resolves mocks automatically.

| Mock | What it provides |
|------|-----------------|
| `@blueprint/db` | Supabase client with auth methods, from(), rpc() |
| `expo-secure-store` | In-memory key-value store |
| `expo-notifications` | Permission and token stubs |
| `expo-router` | useRouter, Link, Stack, Redirect |
| `expo-auth-session` | useAuthRequest, makeRedirectUri |
| `expo-web-browser` | maybeCompleteAuthSession, openAuthSessionAsync |
| `expo-linking` | createURL, parse |
| `expo-constants` | expoConfig with EAS projectId |
| `expo-device` | isDevice, modelId |

### Maestro E2E flows

Flows use env var injection for credentials: `${MAESTRO_TEST_EMAIL:-admin@test.com}`.

| Flow | What it tests |
|------|--------------|
| `login.yaml` | Email/password login, dashboard navigation |
| `signup.yaml` | New account creation with unique email |
| `account-update.yaml` | Profile name edit and save |
| `logout.yaml` | Sign out and return to login screen |

### Turbo caching

`turbo.json` includes a workspace override for `@blueprint/mobile#test` with explicit `inputs` (src, tests, mocks, config) and `outputs` (coverage). Cached by Turborepo.

### Findmyhome fork notes

When forking Blueprint for a new project:

1. Update `apps/mobile/e2e/config.yaml` `appId` to match your `app.json` bundle identifier
2. Update `.github/workflows/mobile-e2e.yml` `MAESTRO_APP_ID` env var
3. Replace `@blueprint/mobile` with your scope in `pnpm --filter` commands
4. Seed users in `supabase/seed.sql` must match Maestro test credentials
5. Add project-specific E2E flows for new screens in `apps/mobile/e2e/`
