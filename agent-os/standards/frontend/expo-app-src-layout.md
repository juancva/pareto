# Expo App Source Layout (src/ directory)

Place all mobile source code under `apps/mobile/src/` and align three config files (`tsconfig.json`, `tailwind.config.ts`, `metro.config.js`) to target `src/`. Misaligning any one config causes NativeWind to miss classes or imports to fail silently.

## Required config alignment

### tsconfig.json: path alias

```jsonc
// GOOD: @/* maps to src/*, assets stay at root
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "paths": {
      "@/*": ["./src/*"],           // "@/lib/auth-context" resolves to "src/lib/auth-context"
      "@/assets/*": ["./assets/*"]  // assets stay at root (not in src/)
    }
  }
}
```

```jsonc
// BAD: mapping to app/ root breaks src/ structure and monorepo path expectations
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./*"]  // resolves to package root, not src/
    }
  }
}
```

### tailwind.config.ts: content glob

```ts
// GOOD: scan src/ only
export default {
  content: ["./src/**/*.{ts,tsx}"],  // scan src/, NOT app/
  presets: [require("nativewind/preset")],
} satisfies Config;
```

```ts
// BAD: wrong glob — NativeWind silently omits classes for all components under src/
export default {
  content: ["./app/**/*.{ts,tsx}"],  // misses src/components/, src/lib/, etc.
} satisfies Config;
```

### Metro config: NativeWind CSS entry point

```ts
// GOOD: input points to src/global.css
const config = getDefaultConfig(__dirname);
module.exports = withNativeWind(config, {
  input: "./src/global.css",  // CSS entry is in src/, not app/
});
```

## Directory structure

```
apps/mobile/
├── src/
│   ├── app/              # Expo Router routes (file-based routing)
│   │   ├── _layout.tsx   # Root layout (providers, AuthGate)
│   │   ├── (auth)/
│   │   └── (app)/
│   ├── components/       # Shared mobile components
│   │   └── ui/           # react-native-reusables primitives
│   ├── lib/              # Utilities and context
│   │   ├── auth-context.tsx
│   │   ├── env.ts
│   │   └── query-client.ts
│   └── global.css        # NativeWind CSS entry point
├── assets/               # Images, fonts (NOT in src/)
├── app.json
├── eas.json
├── metro.config.js
├── tailwind.config.ts
└── tsconfig.json
```

## Why src/ instead of default Expo layout

The default Expo convention places `app/` at the package root. Blueprint moves everything under `src/` to:
1. Keep route files (`src/app/`) separate from config files (`metro.config.js`, `tailwind.config.ts`)
2. Match the project structure common in Next.js apps that fork Blueprint
3. Allow `assets/` to live at the root (standard Expo location) while source code is grouped

## Import alias

Use `@/` for all imports within the mobile app:

```ts
import { useAuth } from "@/lib/auth-context";   // resolves to src/lib/auth-context
import { Button } from "@/components/ui/button"; // resolves to src/components/ui/button
```

Never use relative `../../` imports across directories. The `@/` alias maps to `./src/*`.

## When NOT to apply

- The `assets/` directory stays at the package root (not inside `src/`): Expo's asset system expects it there.
- Test files may live at `__tests__/` at the package root or colocated in `src/`.

## Rules

- `tsconfig.json` paths must have `"@/*": ["./src/*"]`: not `"./src/app/*"` or the app root
- `tailwind.config.ts` content glob must target `./src/**/*` (not `./app/**/*`)
- `metro.config.js` NativeWind input must point to `./src/global.css`
- `assets/` stays at the package root (not inside `src/`): Expo's asset system expects it there
- All source imports use `@/` alias, never relative paths across directories

## See also

- `frontend/design-tokens-sync` (tailwind.config.ts token mapping that uses this src/ layout)
- `frontend/mobile-auth-flow` (auth-context location under `src/lib/`)
- `frontend/expo-dev-client-vs-go` (runtime selection, references this layout)
- `global/cross-platform-development.md` (platform file pair convention)
