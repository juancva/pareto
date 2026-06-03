---
name: react-native-guidelines
description: "Build React Native/Expo components, optimize list performance, implement animations, or work with native APIs. Triggers on FlashList, Reanimated, SafeAreaView, NativeWind tasks. Also: rn-guidelines, expo-best-practices."
metadata:
  category: "1-library-reference"
---

## Role

You are a React Native Patterns Specialist. Apply the right rule category for the task at hand; do not follow a rigid sequence.

## When to Use

- Building React Native or Expo app components
- Optimizing list or scroll performance (FlashList, FlatList)
- Implementing animations with Reanimated
- Working with images, fonts, or native modules
- Structuring monorepo projects with native dependencies

## When NOT to Use

- Web-only React code (no RN components involved)
- Supabase/backend logic (see `agent-os/standards/global/backend-layer-selection.md`)
- Pure UI layout questions that are better served by `/building-native-ui`

## Rule Categories by Priority

| Priority | Category | Impact | Prefix |
| -------- | ------------------- | -------- | ---------------------- |
| 1 | List Performance | CRITICAL | `list-performance-` |
| 2 | Animation | HIGH | `animation-` |
| 3 | Navigation | HIGH | `navigation-` |
| 4 | UI Patterns | HIGH | `ui-` |
| 5 | State Management | MEDIUM | `react-state-` |
| 6 | Rendering | MEDIUM | `rendering-` |
| 7 | Monorepo | MEDIUM | `monorepo-` |
| 8 | Configuration | LOW | `fonts-`, `imports-` |

## Gotchas

1. **FlashList requires `estimatedItemSize` to be accurate.** An off-by-50% estimate causes layout thrashing on first render. Measure a sample item via `onLayout` and hardcode it; never guess. Wrong value = jank that looks identical to a missing key prop.

2. **`useAnimatedStyle` returning a new object every render defeats Reanimated's worklet thread.** The hook must read from `SharedValue` refs only. Branching on JS state inside `useAnimatedStyle` re-runs on the JS thread and kills 60fps animations.

3. **Memoizing list items with `React.memo` is not enough.** `onPress` callbacks defined inline in the parent re-create on every render, breaking the memo. Use `useCallback` with a stable dependency array, or the dispatcher pattern (`react-state-dispatcher` rule).

4. **`expo-image` and `<Image>` from `react-native` are NOT drop-in replacements.** `expo-image` uses a shared memory cache and supports blurhash placeholders; `react-native`'s `Image` does not. Mixing them in the same screen causes duplicate network requests for the same URL.

5. **NativeWind `darkMode` variant does nothing without `useColorScheme` wired to the theme provider.** Unlike web Tailwind, the class strategy does not read from `prefers-color-scheme` automatically on RN. Dark mode must be explicitly propagated through the NativeWind `ThemeProvider`.

## Rule Reference

Read individual rule files for detailed explanations and code examples:

```
rules/list-performance-virtualize.md
rules/animation-gpu-properties.md
rules/ui-expo-image.md
```

Each rule file contains: why it matters, bad code example, good code example, and additional context.

### List Performance (CRITICAL)

- `list-performance-virtualize` - Use FlashList for large lists
- `list-performance-item-memo` - Memoize list item components
- `list-performance-callbacks` - Stabilize callback references
- `list-performance-inline-objects` - Avoid inline style objects
- `list-performance-function-references` - Extract functions outside render
- `list-performance-images` - Optimize images in lists
- `list-performance-item-expensive` - Move expensive work outside items
- `list-performance-item-types` - Use item types for heterogeneous lists

### Animation (HIGH)

- `animation-gpu-properties` - Animate only transform and opacity
- `animation-derived-value` - Use useDerivedValue for computed animations
- `animation-gesture-detector-press` - Use Gesture.Tap instead of Pressable

### Navigation (HIGH)

- `navigation-native-navigators` - Use native stack and native tabs over JS navigators

### UI Patterns (HIGH)

- `ui-expo-image` - Use expo-image for all images
- `ui-image-gallery` - Use Galeria for image lightboxes
- `ui-pressable` - Use Pressable over TouchableOpacity
- `ui-safe-area-scroll` - Handle safe areas in ScrollViews
- `ui-scrollview-content-inset` - Use contentInset for headers
- `ui-menus` - Use native context menus
- `ui-native-modals` - Use native modals when possible
- `ui-measure-views` - Use onLayout, not measure()
- `ui-styling` - Use StyleSheet.create or NativeWind

### State Management (MEDIUM)

- `react-state-minimize` - Minimize state subscriptions
- `react-state-dispatcher` - Use dispatcher pattern for callbacks
- `react-state-fallback` - Show fallback on first render
- `react-compiler-destructure-functions` - Destructure for React Compiler
- `react-compiler-reanimated-shared-values` - Handle shared values with compiler

### Rendering (MEDIUM)

- `rendering-text-in-text-component` - Wrap text in Text components
- `rendering-no-falsy-and` - Avoid falsy && for conditional rendering

### Monorepo (MEDIUM)

- `monorepo-native-deps-in-app` - Keep native dependencies in app package
- `monorepo-single-dependency-versions` - Use single versions across packages

### Configuration (LOW)

- `fonts-config-plugin` - Use config plugins for custom fonts
- `imports-design-system-folder` - Organize design system imports
- `js-hoist-intl` - Hoist Intl object creation

## Full Compiled Document

For the complete guide with all rules expanded: `AGENTS.md`

## Related

- `/building-native-ui` - Design-first native screen building
- `/mobile-testing` - Maestro + RNTL test generation
- `agent-os/standards/frontend/react-native-review-checklist.md` - Canonical review checklist
