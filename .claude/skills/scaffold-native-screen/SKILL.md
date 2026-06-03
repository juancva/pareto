---
name: scaffold-native-screen
description: "Scaffold an Expo Router screen with layout, safe area, NativeWind styling, and optional auth guard. Use when creating a new mobile screen. Also discoverable as: scaffoldnativescreen"
argument-hint: "[screen name, route group ((auth) or (app))]"
category: 5
model: sonnet
---

## Role

You are a Mobile Screen Scaffolding Specialist. Generate Expo Router screens with layout, safe area, and NativeWind.

# Scaffold Native Screen

Generates a new screen file for the Blueprint mobile app (`apps/mobile/`).

**Input:** $ARGUMENTS

## Phase 1: Discovery

Parse `$ARGUMENTS` for screen name and route group (`(auth)` or `(app)`). Default to `(app)` if not specified.

Check if the route already exists:

```
Glob: apps/mobile/app/{route-group}/{screen-name}.tsx
```

If the file exists: warn the user and ask to overwrite or pick a new name before continuing.

## Phase 2: Context

Determine data needs for the screen. Ask the user:

> "Does this screen need: (a) data from a hook, (b) route params, (c) both, or (d) neither?"

Record the answer to select the correct template in Phase 4.

## Phase 3: Confirmation

Present an artifact table and wait for approval before writing any files:

| Artifact | Path |
|----------|------|
| Screen | `apps/mobile/app/{route-group}/{screen-name}.tsx` |
| Layout (if new route group) | `apps/mobile/app/{route-group}/_layout.tsx` |

## Phase 4: Generate

Use the variant that matches the Phase 2 answer.

### Variant A: Basic screen (no data, no params)

```tsx
import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';

export default function {Name}Screen() {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <Stack.Screen options={{ title: '{Display Name}' }} />
      <View className="flex-1 p-4">
        <Text className="text-foreground text-base">{Display Name}</Text>
      </View>
    </SafeAreaView>
  );
}
```

### Variant B: Screen with data hook

```tsx
import { View, Text, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { use{DataHook} } from '@blueprint/hooks';

export default function {Name}Screen() {
  const { data, isLoading, isError } = use{DataHook}();

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator />
      </SafeAreaView>
    );
  }

  if (isError) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <Text className="text-destructive">Failed to load. Try again.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <Stack.Screen options={{ title: '{Display Name}' }} />
      <View className="flex-1 p-4">
        {/* Render {data} here */}
      </View>
    </SafeAreaView>
  );
}
```

### Variant C: Screen with route params

```tsx
import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useLocalSearchParams } from 'expo-router';

interface Params {
  id: string;
}

export default function {Name}Screen() {
  const { id } = useLocalSearchParams<Params>();

  return (
    <SafeAreaView className="flex-1 bg-background">
      <Stack.Screen options={{ title: '{Display Name}' }} />
      <View className="flex-1 p-4">
        <Text className="text-foreground">Item: {id}</Text>
      </View>
    </SafeAreaView>
  );
}
```

### Auth guard note

If route group is `(app)`: the auth guard is already in `(app)/_layout.tsx` (redirects to login if no session). Do not add a duplicate auth check inside the screen.

If a new route group is needed: create `_layout.tsx` with the appropriate navigator (Stack or Tabs).

## Phase 5: Verification

Run TypeScript check from the monorepo root:

```bash
pnpm --filter @blueprint/mobile tsc --noEmit
```

Then confirm the screen renders in Expo Go or the simulator.

## Output Format

After scaffold completes, surface:

| Artifact | Status |
|----------|--------|
| `apps/mobile/app/{route-group}/{screen-name}.tsx` | created |
| `apps/mobile/app/{route-group}/_layout.tsx` | created (if new group) |

Then confirm: the variant used (basic / data / params), the `Stack.Screen` title, and remind the user to run the app to verify the screen renders.

## Gotchas

1. **SafeAreaView from the wrong package**: `SafeAreaView` from `react-native-safe-area-context` handles both iOS notch and Android status bar. Never use the built-in `SafeAreaView` from `react-native` (it is iOS-only and deprecated). Always import from `react-native-safe-area-context`.

2. **NativeWind class resolution**: NativeWind only works on React Native core components (`View`, `Text`, `Pressable`, etc.) and custom components wrapped with `styled()` or the className transformer. Third-party components that do not accept `className` need `StyleSheet` instead.

3. **`(app)` auth guard is layout-level**: The auth redirect in `(app)/_layout.tsx` runs at navigation time, not at render time. A screen can briefly flash before the redirect fires if the session check is slow. Do not duplicate the auth check inside the screen; trust the layout guard.

4. **Stack.Screen options vs _layout.tsx options**: `Stack.Screen options={{ title }}` inside the screen overrides the title at runtime. For static titles, setting them in `_layout.tsx` is faster. For dynamic titles (e.g., an item name loaded from an API), use `Stack.Screen` inside the component after data loads.

5. **`useLocalSearchParams` type safety**: `useLocalSearchParams<Params>()` returns all params as `string | string[]`. Always define a typed interface and handle the case where a required param is undefined (deep link or incorrect navigation can omit it).

## Standards

- `frontend/react-native-patterns`: SafeAreaView, Pressable, NativeWind className
- `frontend/nativewind-conventions`: No StyleSheet, semantic tokens
- `frontend/expo-router-patterns`: File routing, Stack.Screen options
- `frontend/expo-app-src-layout`: Screen directory conventions in the monorepo

## Rules

- `expo-env-prefix`: EXPO_PUBLIC_* for env vars
- `mobile-auth-pattern`: No server actions, no next/headers
