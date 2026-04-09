# Expo Router Patterns

Expo Router v4 file-based routing conventions for the Blueprint mobile app. Mirrors the web route structure where possible.

## Route group structure

Route groups mirror the web app layout:

```
app/
├── (auth)/
│   ├── _layout.tsx        # Stack navigator, no header
│   ├── login.tsx
│   ├── sign-up.tsx
│   └── forgot-password.tsx
├── (app)/
│   ├── _layout.tsx        # Tabs navigator, auth guard
│   ├── (tabs)/
│   │   ├── _layout.tsx    # Bottom tab bar config
│   │   ├── dashboard.tsx
│   │   ├── account.tsx
│   │   └── settings.tsx
│   └── notifications.tsx  # Stack screen inside app group
├── _layout.tsx            # Root Stack (splash, auth check)
└── +not-found.tsx         # 404 fallback
```

`(auth)` for unauthenticated flows, `(app)` for authenticated flows.

## Layout files are required

Every route group needs a `_layout.tsx` that defines the navigator type:

```tsx
// app/(auth)/_layout.tsx
import { Stack } from "expo-router";

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Screen name="sign-up" />
    </Stack>
  );
}
```

Without a `_layout.tsx`, the route group has no navigator and screens will not render.

## Auth guard pattern

Check session in the authenticated layout. Redirect if no session:

```tsx
// app/(app)/_layout.tsx
import { Redirect, Tabs } from "expo-router";
import { useSession } from "@/hooks/use-session";

export default function AppLayout() {
  const { session, isLoading } = useSession();

  if (isLoading) return null; // splash screen still visible

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Tabs>
      <Tabs.Screen name="dashboard" options={{ title: "Home" }} />
      <Tabs.Screen name="account" options={{ title: "Account" }} />
    </Tabs>
  );
}
```

The auth guard lives in the layout, not in individual screens.

## Bottom tabs for main navigation

Mobile replaces the web sidebar with bottom tabs. Use `Tabs` from `expo-router`:

```tsx
import { Tabs } from "expo-router";
import { Home, User, Settings } from "lucide-react-native";

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: "#3b82f6" }}>
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
```

## Tab icons from lucide-react-native

Use `lucide-react-native` for tab bar icons. This matches the web app's `lucide-react` icon set, keeping visual consistency across platforms.

## Deep linking

Configure in `app.json`:

```json
{
  "expo": {
    "scheme": "blueprint",
    "ios": {
      "associatedDomains": ["applinks:app.blueprint.dev"]
    },
    "android": {
      "intentFilters": [
        {
          "action": "VIEW",
          "autoVerify": true,
          "data": [{ "scheme": "https", "host": "app.blueprint.dev" }],
          "category": ["BROWSABLE", "DEFAULT"]
        }
      ]
    }
  }
}
```

Custom scheme (`blueprint://`) for development. Universal Links (iOS) and App Links (Android) for production.

## Typed routes

Enable type-safe `href` props in `app.json`:

```json
{
  "expo": {
    "experiments": {
      "typedRoutes": true
    }
  }
}
```

With typed routes enabled, TypeScript catches invalid route strings at compile time.

## 404 handling

Place `+not-found.tsx` at the app root:

```tsx
// app/+not-found.tsx
import { Link, Stack } from "expo-router";
import { View, Text } from "react-native";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Not Found" }} />
      <View className="bg-background flex-1 items-center justify-center">
        <Text className="text-foreground text-lg">Page not found</Text>
        <Link href="/(app)/dashboard" className="text-primary mt-4">
          Go home
        </Link>
      </View>
    </>
  );
}
```

## Screen options

Set screen options in the layout file, not in individual screens:

```tsx
<Stack.Screen
  name="profile"
  options={{
    title: "Profile",
    headerShown: false,
    presentation: "modal", // slides up from bottom
  }}
/>
```

Use `presentation: "modal"` for screens that overlay the current content (edit forms, detail views, confirmations).

## Splash screen until auth resolves

Keep the splash screen visible until the auth state is determined:

```tsx
// app/_layout.tsx
import { SplashScreen } from "expo-router";
import { useEffect } from "react";
import { useSession } from "@/hooks/use-session";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { isLoading } = useSession();

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hideAsync();
    }
  }, [isLoading]);

  if (isLoading) return null;

  return <RootNavigator />;
}
```

Never show a blank screen or loading spinner while checking auth. The native splash screen provides a seamless transition.

## Programmatic navigation

```tsx
import { router } from "expo-router";

// Push (adds to stack)
router.push("/(app)/account");

// Replace (no back button)
router.replace("/(auth)/login");

// Back
router.back();
```

Use `router` from `expo-router` for imperative navigation. Never use React Navigation's `navigation` object directly.

## Related Standards

- **Auth flow detail:** `frontend/mobile-auth-flow` -- the 3-part pattern (getSession + onAuthStateChange + AppState) and the AuthGate component used in Blueprint's actual root layout
- **Source layout:** `frontend/expo-app-src-layout` -- Blueprint uses `src/` directory (routes live at `src/app/`, not `app/`)
- **Error boundaries:** `frontend/expo-router-error-boundaries` -- ErrorBoundary export pattern per layout

## Rules

- **Route groups** mirror web: `(auth)` for public, `(app)` for authenticated
- **Every route group** needs a `_layout.tsx` with a navigator
- **Auth guard** in `(app)/_layout.tsx` using `<Redirect>`, not in individual screens
- **Bottom tabs** replace the web sidebar for main navigation
- **lucide-react-native** for tab icons (matches web's lucide-react)
- **Deep linking** configured in `app.json` with scheme + Universal/App Links
- **Typed routes** enabled via `experiments.typedRoutes: true`
- **+not-found.tsx** at app root for 404 handling
- **Screen options** set in layout files, not individual screens
- **Splash screen** stays visible until auth state resolves
- **router** from `expo-router` for programmatic navigation, never `navigation.navigate`
