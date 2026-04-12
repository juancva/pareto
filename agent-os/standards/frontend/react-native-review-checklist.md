---
name: react-native-review-checklist
description: Canonical review checklist for Expo/React Native code. SSoT for mobile-reviewer agent, code-review skill, and full-review command.
domain: frontend
tech: [expo, react-native, nativewind]
status: active
---

# React Native / Expo Review Checklist

SSoT for all mobile review checks. Referenced by:
- `mobile-reviewer` agent (`~/.claude/agents/mobile-reviewer.md`)
- `code-review` skill (React Native section)
- `security-review` skill (Mobile Security section)
- `edge-cases-review` skill (Category 13)
- `/full-review` command (mobile dispatch)

## 6 Review Categories

### 1. Component Quality

Links to: `frontend/react-native-patterns.md`, `frontend/nativewind-conventions.md`

- `FlatList` (not `ScrollView` + `.map()`) for any dynamic list with 10+ items
- `SafeAreaView` on all top-level screens (avoid notch/status bar overlap)
- `Pressable` over `TouchableOpacity` (better a11y, ripple support)
- `expo-image` over `react-native` `Image` (caching, perf, placeholder)
- `KeyboardAvoidingView` on every screen with a form input
- `expo-haptics` for tactile feedback on primary actions

### 2. NativeWind Compliance

Links to: `frontend/nativewind-conventions.md`

- `className` always; NO `StyleSheet.create` in new code
- Semantic tokens from design system (no arbitrary Tailwind values when a token exists)
- `dark:` variants wherever a light style is set
- No inline `style={{...}}` unless dynamic value requires it
- Platform prefixes (`ios:`/`android:`) only when platforms diverge visually

### 3. Performance

Links to: `frontend/react-native-patterns.md`, `global/pareto-testing.md`

- `React.memo`/`useMemo`/`useCallback` where it prevents real re-renders (not everywhere)
- `FlatList` with `keyExtractor` + `getItemLayout` (when row height is fixed)
- Handlers passed to children wrapped in `useCallback`
- Lazy imports (`React.lazy` / dynamic `import()`) for heavy screens
- No expensive operations in render
- All subscriptions/timers disposed in cleanup
- `InteractionManager.runAfterInteractions()` for heavy post-navigation work

### 4. Auth and Security

Links to: `frontend/native-auth-flow.md`, `global/security-first.md`

- `expo-secure-store` for ALL tokens (NEVER `AsyncStorage` for sensitive data) — CRITICAL
- PKCE flow for OAuth (via `expo-auth-session` + `expo-web-browser`)
- `AppState` listener refreshes token on foreground
- No `"use server"` directives (web-only)
- No `next/headers` imports (web-only)
- `EXPO_PUBLIC_*` prefix for env vars (NEVER `NEXT_PUBLIC_*` in mobile) — CRITICAL
- No hardcoded API keys or secrets
- Deep link scheme validation (prevent universal link hijacking)
- `app.json` permissions audit: least privilege (camera/contacts/location)

### 5. Accessibility

Links to: `frontend/accessibility-baseline.md`

- `accessibilityLabel` on every interactive element
- `accessibilityRole` set correctly (`button`, `link`, `header`, etc.)
- Touch targets 44pt minimum (`min-h-11 min-w-11` on icon buttons) — WCAG 2.5.8
- `accessibilityHint` for non-obvious actions
- Focus management after navigation (announce screen changes)
- Screen reader testing hints documented in PR description

### 6. UX States

Links to: `frontend/async-ui-states.md`

- Loading, error, and empty state per screen
- Offline handling (NetInfo check or graceful degradation)
- Pull-to-refresh on list screens
- Keyboard avoidance on form screens
- `AppState` background/foreground transitions handled (pause video, refresh data)
- Deep link cold start vs warm start (different nav stacks)
- Orientation changes don't break layout mid-flow

## Severity Classification

| Severity | Examples |
|----------|----------|
| **Critical** | Token in `AsyncStorage`, hardcoded secret, `"use server"` in mobile, `NEXT_PUBLIC_` prefix, missing `SafeAreaView` causing overlap, memory leak (undisposed subscription) |
| **Should-fix** | `StyleSheet.create` in new code, missing `KeyboardAvoidingView`, `ScrollView` + `.map()` for dynamic list, missing error/empty state, missing `accessibilityLabel` on primary CTA |
| **Nit** | Missing `accessibilityHint` on clear button, minor perf optimization opportunity |
| **Pre-existing** | Issues in unchanged adjacent code (never block merge) |

## Cross-Platform Package Rules (if `packages/` in diff)

Links to: `global/cross-platform-development.md`, `global/platform-package-rules.md`

- No `next`, `next/headers`, `react-dom`, `posthog-js` imports in `packages/`
- `.web.ts` / `.native.ts` files come in complete pairs with shared base `.ts` (types)
- Shared hooks don't reference `window`, `document`, `localStorage`
