# NativeWind Conventions

NativeWind v4 styling conventions for the Blueprint mobile app. NativeWind compiles Tailwind CSS to React Native StyleSheet objects at build time.

## className over StyleSheet

All React Native components accept the `className` prop via NativeWind. Use it instead of `StyleSheet.create`.

```tsx
// GOOD
<View className="bg-background flex-1 items-center justify-center">
  <Text className="text-foreground text-lg font-semibold">Hello</Text>
</View>;

// BAD
const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center" },
  text: { fontSize: 18, fontWeight: "600" },
});
```

## Platform-specific classes

NativeWind supports platform prefixes for conditional styling:

```tsx
// Different background per platform
<View className="bg-background ios:bg-blue-50 android:bg-green-50" />

// Platform-specific padding (iOS has larger safe areas)
<View className="p-4 ios:pt-6" />
```

Prefixes: `ios:`, `android:`, `web:`. Only use when platforms genuinely need different values.

## Dark mode

Use the `dark:` prefix, same as web Tailwind. NativeWind detects the OS theme automatically.

```tsx
<View className="bg-white dark:bg-gray-900">
  <Text className="text-gray-900 dark:text-gray-100">Theme-aware text</Text>
</View>
```

Prefer semantic tokens (`bg-background`, `text-foreground`) over raw colors. The `dark:` prefix is for cases where semantic tokens are not sufficient.

### Dark mode gotcha: `darkMode: "class"` is a silent no-op in React Native

**WRONG — do NOT add `darkMode: "class"` to `tailwind.config.ts` in Expo projects:**

```ts
// BAD: no-op in React Native (no DOM, no CSS class toggling)
export default {
  darkMode: "class",
  presets: [require("nativewind/preset")],
  // ...
} satisfies Config;
```

NativeWind v4 does not use Tailwind's `darkMode: "class"` strategy. There is no DOM in React Native, so no CSS class is ever toggled on a root element. Adding this line produces zero errors but also zero dark mode behavior — a silent failure.

**Correct approach for dark mode in NativeWind v4:**

1. Do NOT set `darkMode` in `tailwind.config.ts`
2. Map dark token values in `packages/config/tailwind/tokens.ts` (add a `dark` key alongside `light`)
3. Wire `useColorScheme()` from NativeWind (or React Native's `Appearance` API) at app startup to drive `dark:` variant rendering

```ts
// GOOD: no darkMode key in tailwind.config.ts
// Dark tokens are driven by the OS color scheme automatically via NativeWind preset
export default {
  presets: [require("nativewind/preset")],
  theme: {
    extend: { colors: tokens.light },
  },
} satisfies Config;
```

The `dark:` prefix in `className` still works correctly — NativeWind handles it via the Appearance API, not via a CSS class. The `darkMode: "class"` key is a web-only Tailwind setting that NativeWind ignores.

## Design tokens

Import shared tokens from the config package. Never hardcode color hex values.

```ts
// tailwind.config.ts in apps/mobile
import { colors, spacing } from "@blueprint/config/tailwind/tokens";

export default {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "../../packages/ui-mobile/**/*.{ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors,
      spacing,
    },
  },
};
```

## NativeWind preset is required

Always include the NativeWind preset in the Tailwind config:

```ts
// GOOD
presets: [require("nativewind/preset")],

// BAD — NativeWind class compilation will not work
presets: [],
```

## Content paths

The `content` array must include every directory that uses `className`:

```ts
// Blueprint uses src/ directory layout
content: ["./src/**/*.{ts,tsx}"],
```

Note: Blueprint mobile uses `src/` as the source root (not `app/` at the package root). See `frontend/expo-app-src-layout` for the full directory structure.

Missing a path means classes in that directory are purged and silently fail.

## global.css setup

`apps/mobile/global.css` must import Tailwind directives:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

This file is the entry point for NativeWind's CSS processing.

## Metro config integration

Metro must be wrapped with `withNativeWind` to enable CSS processing:

```ts
// metro.config.js
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: "./src/global.css" }); // Blueprint: CSS entry in src/
```

Without this wrapper, `className` props are ignored at runtime.

## Avoid arbitrary values

```tsx
// BAD — breaks the spacing scale, harder to maintain
<View className="w-[137px] mt-[23px]" />

// GOOD — use the spacing scale
<View className="w-36 mt-6" />
```

Arbitrary values (`w-[Xpx]`) bypass the design system. On mobile, inconsistent spacing is more noticeable due to smaller screens. Use the Tailwind spacing scale.

## Text must be inside Text

React Native requires all text to be inside a `<Text>` component. NativeWind does not change this requirement.

```tsx
// GOOD
<View className="p-4">
  <Text className="text-foreground">Hello</Text>
</View>

// BAD — crashes at runtime
<View className="p-4">
  Hello
</View>
```

This is the most common error when porting web components to React Native.

## Rules

- **className** for all styling, never `StyleSheet.create` or inline style objects
- **Platform prefixes** (`ios:`, `android:`) only when platforms need different values
- **dark:** prefix for dark mode, prefer semantic tokens when available
- **Design tokens** from `@blueprint/config/tailwind/tokens`, never hardcoded hex values
- **NativeWind preset** required in every `tailwind.config.ts`
- **Content paths** must include all directories and consumed packages using className
- **global.css** with Tailwind directives is mandatory
- **Metro config** must use `withNativeWind` wrapper
- **No arbitrary values** on mobile: use the spacing scale
- **Text inside Text**: all string content must be wrapped in `<Text>`
