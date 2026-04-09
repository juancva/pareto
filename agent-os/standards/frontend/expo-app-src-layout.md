# Expo App Source Layout (src/ directory)

Blueprint mobile uses `apps/mobile/src/` as the source root -- NOT the default Expo convention of co-locating everything in `app/` at the package root. Three config files must align for this to work.

## Required config alignment

### tsconfig.json -- path alias

```jsonc
// apps/mobile/tsconfig.json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "paths": {
      "@/*": ["./src/*"],       // "@/lib/auth-context" resolves to "src/lib/auth-context"
      "@/assets/*": ["./assets/*"]  // assets stay at root (not in src/)
    }
  }
}
```

### tailwind.config.ts -- content glob

```ts
// apps/mobile/tailwind.config.ts
export default {
  content: ["./src/**/*.{ts,tsx}"],  // scan src/ only, NOT app/
  presets: [require("nativewind/preset")],
  // ...
} satisfies Config;
```

Without `./src/**/*` in `content`, NativeWind won't generate classes for components in `src/`.

### Metro config -- NativeWind CSS entry point

```ts
// apps/mobile/metro.config.js
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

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
import { useAuth } from "@/lib/auth-context";  // resolves to src/lib/auth-context
import { Button } from "@/components/ui/button"; // resolves to src/components/ui/button
```

Never use relative `../../` imports across directories. The `@/` alias maps to `./src/*`.

## Rules

- `tsconfig.json` paths must have `"@/*": ["./src/*"]` -- not `"./src/app/*"` or the app root
- `tailwind.config.ts` content glob must target `./src/**/*` (not `./app/**/*`)
- `metro.config.js` NativeWind input must point to `./src/global.css`
- `assets/` stays at the package root (not inside `src/`) -- Expo's asset system expects it there
- All source imports use `@/` alias, never relative paths across directories
