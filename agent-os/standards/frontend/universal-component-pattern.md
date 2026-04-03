# Universal Component Pattern

Pattern for building features that work on both web (Next.js) and mobile (Expo) in the Blueprint monorepo.

## UI components are NOT universal

Web and mobile use completely different UI primitives. Do not attempt to share visual components.

| Platform | Component library                   | Primitives                 |
| -------- | ----------------------------------- | -------------------------- |
| Web      | shadcn/ui (Radix)                   | HTML div, button, input    |
| Mobile   | react-native-reusables (NativeWind) | View, Pressable, TextInput |

Each app owns its component library independently. `apps/web/components/` and `apps/mobile/components/` are separate.

## Shared prop interfaces

When web and mobile components serve the same purpose, define shared TypeScript props:

```ts
// packages/types/src/notification.ts
export interface NotificationBellProps {
  unreadCount: number;
  onPress: () => void;
  showBadge?: boolean;
}
```

```tsx
// apps/web/components/notification-bell.tsx
import type { NotificationBellProps } from "@blueprint/types";

export function NotificationBell({ unreadCount, onPress, showBadge }: NotificationBellProps) {
  return (
    <button onClick={onPress} className="relative">
      <Bell className="h-5 w-5" />
      {showBadge && unreadCount > 0 && (
        <span className="bg-destructive absolute -top-1 -right-1 rounded-full px-1 text-xs">
          {unreadCount}
        </span>
      )}
    </button>
  );
}
```

```tsx
// apps/mobile/components/notification-bell.tsx
import type { NotificationBellProps } from "@blueprint/types";

export function NotificationBell({ unreadCount, onPress, showBadge }: NotificationBellProps) {
  return (
    <Pressable onPress={onPress} className="relative">
      <Bell size={20} color={colors.foreground} />
      {showBadge && unreadCount > 0 && (
        <View className="bg-destructive absolute -top-1 -right-1 rounded-full px-1">
          <Text className="text-destructive-foreground text-xs">{unreadCount}</Text>
        </View>
      )}
    </Pressable>
  );
}
```

Shared types keep the two implementations aligned without forcing shared rendering.

## Logic sharing via hooks

Hooks in `packages/hooks/` are universal. Both platforms consume the same data-fetching and state logic:

```ts
// packages/hooks/src/use-profile.ts
import { useQuery } from "@tanstack/react-query";

export function useProfile(userId: string) {
  return useQuery({
    queryKey: ["profile", userId],
    queryFn: () => fetchProfile(userId),
  });
}
```

```tsx
// apps/web/app/(app)/portal/account/page.tsx
import { useProfile } from "@blueprint/hooks";

// apps/mobile/app/(app)/account.tsx
import { useProfile } from "@blueprint/hooks";
```

React Query, Zustand, and plain TypeScript utilities work identically on both platforms.

## Platform-specific logic files

When business logic calls platform-specific APIs (camera, file system, OAuth), use the `.web.ts` / `.native.ts` extension split:

```
packages/auth/
├── src/
│   ├── oauth.web.ts      # Uses window.location for redirect
│   ├── oauth.native.ts   # Uses expo-auth-session for in-app browser
│   └── oauth.ts          # Shared types and constants
```

```ts
// packages/auth/src/oauth.web.ts
export async function startOAuth(provider: string) {
  window.location.href = `/api/auth/${provider}`;
}

// packages/auth/src/oauth.native.ts
import * as AuthSession from "expo-auth-session";

export async function startOAuth(provider: string) {
  const result = await AuthSession.startAsync({
    authUrl: `${API_URL}/api/auth/${provider}`,
  });
  return result;
}
```

Metro (mobile) resolves `.native.ts` automatically. Next.js resolves `.web.ts` via Webpack/Turbopack config.

## Decision tree

When building a new piece of functionality, follow this order:

```
1. Is it pure logic with no UI?
   → packages/hooks/ or packages/utils/
   → One file, both platforms consume it

2. Is it a UI component?
   → apps/web/components/ (shadcn/Radix)
   → apps/mobile/components/ (RN/NativeWind)
   → Two separate files, optionally sharing a prop interface from packages/types/

3. Is it logic that calls platform APIs?
   → .web.ts / .native.ts split in the relevant package
   → Shared interface in a plain .ts file
```

## Anti-pattern: shared UI package

```
// BAD — do NOT create this
packages/ui/
├── button.tsx        # tries to render on both platforms
├── button.web.tsx    # platform resolve complexity
├── button.native.tsx # duplicates what apps/ already has
```

Do not create a `packages/ui` with platform-resolved components. The visual primitives between Radix (HTML) and React Native (View/Text) are too different to share meaningfully. The abstraction cost exceeds the duplication cost.

Each app already has a battle-tested component library (shadcn/ui for web, react-native-reusables for mobile). Wrapping them adds indirection without value.

## Feature development workflow

When building a new feature that spans both platforms, use three separate commits:

1. **Shared hook** in `packages/hooks/` (data fetching, state, types)
2. **Web UI** in `apps/web/` (using shadcn/ui components)
3. **Mobile UI** in `apps/mobile/` (using RN/NativeWind components)

This keeps each commit independently reviewable and deployable.

## Rules

- **UI is platform-specific**: web uses shadcn/ui, mobile uses react-native-reusables. No shared UI package.
- **Shared prop interfaces** in `packages/types/` when components serve the same purpose on both platforms
- **Hooks are universal**: `packages/hooks/` works on both web and mobile (React Query, Zustand, plain TS)
- **Platform-specific logic** uses `.web.ts` / `.native.ts` extension split
- **Decision tree**: pure logic → packages/, UI → apps/, platform APIs → .web.ts/.native.ts
- **Three commits** per cross-platform feature: hook, web UI, mobile UI
- See also: `react-native-patterns` for RN conventions, `nativewind-conventions` for styling, `expo-router-patterns` for navigation
