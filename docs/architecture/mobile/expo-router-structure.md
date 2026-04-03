---
TITLE: Expo Router Structure
AI_CONTEXT: Load when planning native app route structure. Maps web route groups to Expo equivalents.
DEPENDENCIES: [../monorepo/shared-code-inventory.md]
TECH: [expo, react-native]
---

# Expo Router Structure

Expo Router uses file-based routing similar to Next.js App Router. The native app mirrors the web route group pattern.

## Route Groups

```
apps/mobile/app/
  _layout.tsx          # Root layout (auth provider, theme, fonts)
  (auth)/
    _layout.tsx        # Stack navigator, no header
    login.tsx
    sign-up.tsx
    forgot-password.tsx
  (app)/
    _layout.tsx        # Tab navigator (replaces web sidebar)
    portal/
      dashboard.tsx
      account.tsx
    admin/
      users.tsx
      settings.tsx
```

## Key Differences from Web

| Concept          | Web (Next.js)             | Native (Expo Router)                              |
| ---------------- | ------------------------- | ------------------------------------------------- |
| Global nav       | Sidebar (`AppSidebar`)    | Bottom tab bar                                    |
| Auth guard       | `proxy.ts` per request    | `_layout.tsx` redirect via `useSession()`         |
| Route protection | Server-side redirect      | Client-side redirect in root layout               |
| Deep links       | Standard URLs             | Universal links + app scheme config in `app.json` |
| 404 handling     | `not-found.tsx` catch-all | `+not-found.tsx` convention                       |

## Navigation

Bottom tabs for primary sections (Dashboard, Account, Admin). Stack navigators within each tab for drill-down screens. Modal presentation via `presentation: "modal"` in route options.
