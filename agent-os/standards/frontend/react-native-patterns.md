# React Native Patterns

Coding conventions for React Native screens and components in the Blueprint mobile app (Expo + NativeWind).

## Pressable over TouchableOpacity

```tsx
// GOOD — modern API, better press state control
<Pressable onPress={handleSubmit} className="bg-primary rounded-lg p-3">
  <Text>Submit</Text>
</Pressable>

// BAD — deprecated pattern
<TouchableOpacity onPress={handleSubmit}>
  <Text>Submit</Text>
</TouchableOpacity>
```

`Pressable` supports `android_ripple`, hover states (web), and a function-style `style` prop for pressed/hovered states.

## SafeAreaView from the right package

```tsx
// GOOD — respects dynamic insets on all devices
import { SafeAreaView } from "react-native-safe-area-context";

export function ProfileScreen() {
  return <SafeAreaView className="bg-background flex-1">{/* screen content */}</SafeAreaView>;
}

// BAD — core RN SafeAreaView is iOS-only and unreliable
import { SafeAreaView } from "react-native";
```

Every screen's root must be wrapped in `SafeAreaView` from `react-native-safe-area-context`.

## KeyboardAvoidingView per platform

```tsx
import { KeyboardAvoidingView, Platform } from "react-native";

<KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1">
  {/* form content */}
</KeyboardAvoidingView>;
```

iOS needs `behavior="padding"`, Android needs `behavior="height"`. Always wrap forms and screens with text inputs.

## FlatList for dynamic lists

```tsx
// GOOD — virtualized, only renders visible items
<FlatList
  data={notifications}
  keyExtractor={(item) => item.id}
  renderItem={({ item }) => <NotificationRow notification={item} />}
/>

// BAD — renders all items at once, kills performance on long lists
<ScrollView>
  {notifications.map((n) => (
    <NotificationRow key={n.id} notification={n} />
  ))}
</ScrollView>
```

Use `FlatList` for any dynamic data list. For lists with 100+ items, use `FlashList` from `@shopify/flash-list` (drop-in replacement with better recycling).

## StatusBar from expo-status-bar

```tsx
// GOOD — theme-aware, works on both platforms
import { StatusBar } from "expo-status-bar";

<StatusBar style="auto" />;

// BAD — requires manual platform handling
import { StatusBar } from "react-native";
```

Set `style="auto"` so the status bar adapts to light/dark mode automatically.

## Images with expo-image

```tsx
// GOOD — caching, blurhash placeholders, animated transitions
import { Image } from "expo-image";

<Image
  source={{ uri: avatarUrl }}
  placeholder={blurhash}
  contentFit="cover"
  transition={200}
  className="h-12 w-12 rounded-full"
/>;

// BAD — no caching, no placeholder support
import { Image } from "react-native";
```

`expo-image` handles disk caching, memory caching, blurhash/thumbhash placeholders, and smooth transitions out of the box.

## Navigation with Expo Router

```tsx
// GOOD — declarative, file-based
import { Link } from "expo-router";

<Link href="/(app)/account" className="text-primary">
  My Account
</Link>;

// ALSO GOOD — imperative navigation from code
import { router } from "expo-router";

router.push("/(app)/account");

// BAD — React Navigation imperative API
navigation.navigate("Account");
```

Expo Router uses file-based routing. Always use `Link` for user-triggered navigation and `router` for programmatic navigation.

## Platform-specific code

```tsx
import { Platform } from "react-native";

// Simple conditional
const shadowStyle = Platform.OS === "ios" ? "shadow-md" : "elevation-4";

// Platform.select for multiple platforms
const fontFamily = Platform.select({
  ios: "SF Pro",
  android: "Roboto",
  default: "System",
});
```

Use `Platform.OS` for simple checks and `Platform.select` when targeting multiple platforms.

## No inline styles

```tsx
// GOOD — NativeWind className
<View className="flex-1 items-center justify-center bg-background">
  <Text className="text-lg font-semibold text-foreground">Hello</Text>
</View>

// BAD — inline StyleSheet or object styles
<View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
  <Text style={{ fontSize: 18, fontWeight: "600" }}>Hello</Text>
</View>
```

NativeWind provides `className` on all RN components. Use it for all styling. See `nativewind-conventions` for details.

## Haptic feedback for important actions

```tsx
import * as Haptics from "expo-haptics";

async function handleDelete() {
  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  // proceed with delete
}

async function handleToggle() {
  await Haptics.selectionAsync();
  // toggle state
}
```

Use haptics for: submit, delete, toggle, long-press actions, pull-to-refresh completion. Do not use for every tap.

## App state handling for auth refresh

```tsx
import { useEffect } from "react";
import { AppState } from "react-native";

export function useAppStateAuthRefresh() {
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        // User returned from background: refresh session
        supabase.auth.startAutoRefresh();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    });

    return () => subscription.remove();
  }, []);
}
```

Mobile apps go to background frequently. Always refresh auth tokens when the app returns to foreground.

## Rules

- **Pressable** over TouchableOpacity for all press interactions
- **SafeAreaView** from `react-native-safe-area-context` on every screen root
- **KeyboardAvoidingView** with platform-specific behavior on all form screens
- **FlatList** for dynamic lists, **FlashList** for 100+ items
- **expo-status-bar** with `style="auto"` for theme-aware status bar
- **expo-image** for all image rendering (caching, placeholders, transitions)
- **Expo Router** (`Link`, `router`) for all navigation
- **NativeWind className** for all styling (no inline styles, no StyleSheet)
- **expo-haptics** for important user actions
- **AppState listener** to refresh auth when returning from background
