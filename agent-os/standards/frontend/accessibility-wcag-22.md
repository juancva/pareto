---
TITLE: Accessibility (WCAG 2.2) Deep Standard
AI_CONTEXT: Load for any UI work (web or mobile). Expands frontend/accessibility-baseline with WCAG 2.2 specifics, POUR principles, contrast tables, and tiered checklist.
DEPENDENCIES:
  - frontend/accessibility-baseline.md
  - frontend/touch-target-minimum.md
  - frontend/react-native-review-checklist.md
TECH: [global, web, mobile]
---

# Accessibility (WCAG 2.2) Deep Standard

Canonical reference for accessibility work in Blueprint (web and mobile). Expands `frontend/accessibility-baseline.md` with WCAG 2.2 specifics, POUR principles, contrast tables, and a tiered enforcement checklist.

**When to use this vs. baseline:** `accessibility-baseline.md` gives the quick Pareto checklist for every UI task. This standard is for deeper work: audits, legal-exposure features (payments, auth, healthcare), review by `frontend-reviewer` / `mobile-reviewer`, and WCAG 2.2-specific compliance.

**Skill pair:** The `accessibility` skill (`~/.claude/skills/accessibility/`) ships `references/A11Y-PATTERNS.md` and `references/WCAG.md` with code patterns (ARIA, keyboard handlers, screen reader flows). Load that skill for implementation; load this standard for review and conformance.

## POUR Principles (foundation)

Every UI must be:

1. **Perceivable** — information and UI must be presentable in ways users can perceive (text alternatives, captions, contrast, resizable text).
2. **Operable** — UI and navigation must be operable (keyboard accessible, enough time, no seizures, navigable, input modalities).
3. **Understandable** — information and operation must be understandable (readable, predictable, input assistance).
4. **Robust** — content must be robust enough to work with current and future user agents including assistive tech.

If a design or code decision fails one of these, it fails WCAG.

## WCAG 2.2 New Success Criteria (June 2023)

These are the new criteria added in WCAG 2.2 over 2.1. Every one of them is testable and every one of them is frequently violated.

| SC | Level | Name | What it means |
|---|---|---|---|
| 2.4.11 | AA | Focus Not Obscured (Minimum) | When an element receives focus, it is not entirely hidden by author-created content (sticky headers, cookie banners, chat widgets) |
| 2.4.12 | AAA | Focus Not Obscured (Enhanced) | No part of the focused element is hidden |
| 2.4.13 | AAA | Focus Appearance | Focus indicator meets size + contrast requirements |
| 2.5.7 | AA | Dragging Movements | Any functionality that uses dragging has a single-pointer alternative (click, tap) |
| 2.5.8 | AA | Target Size (Minimum) | Pointer targets are at least 24x24 CSS pixels (Blueprint stricter default: 44x44 per `touch-target-minimum`) |
| 3.2.6 | A | Consistent Help | Help mechanisms (contact info, chat, FAQ link) appear in the same relative order across pages |
| 3.3.7 | A | Redundant Entry | Information previously entered is auto-populated or available for selection on subsequent steps |
| 3.3.8 | AA | Accessible Authentication (Minimum) | No cognitive function test (remembering, transcribing) required for auth unless there is an alternative (paste allowed, biometrics, etc.) |
| 3.3.9 | AAA | Accessible Authentication (Enhanced) | No cognitive function test at all for auth |

**Blueprint minimum:** AA conformance = all AA criteria including the 2.2 additions above.

## Contrast Tables

| Text type | AA minimum | AAA target |
|---|---|---|
| Normal text (< 18pt or < 14pt bold) | 4.5:1 | 7:1 |
| Large text (>= 18pt or >= 14pt bold) | 3:1 | 4.5:1 |
| UI components and graphical objects (icons, borders, focus rings) | 3:1 | 3:1 |
| Incidental text (logos, disabled controls, decoration) | none | none |

Blueprint semantic tokens (OKLCH) are tuned for AA in both light and dark modes. Never override with hardcoded hex/rgb.

## Tiered Enforcement Checklist

Reviewers (`frontend-reviewer`, `mobile-reviewer`) group findings by severity.

### Critical (blocks merge)

- [ ] Keyboard trap in any interactive region (Esc closes modals, Tab cycles through, Shift+Tab reverses)
- [ ] Auth flow requires cognitive function test (blocks 3.3.8) — e.g., "type the word above" with no paste allowed and no biometric fallback
- [ ] Focus indicator missing or < 3:1 contrast on any interactive element
- [ ] Form fields without programmatic labels (`<label for>`, `aria-label`, or `aria-labelledby`)
- [ ] Images conveying information without `alt` text
- [ ] Click-only functionality without keyboard alternative (failing 2.1.1)
- [ ] Touch targets < 44x44 (Blueprint default; WCAG AA minimum is 24x24)
- [ ] Destructive actions reachable by keyboard without confirmation when also requiring confirm for mouse
- [ ] Mobile: missing `accessibilityLabel` / `accessibilityRole` on Pressable/TouchableOpacity

### Serious (must fix before ship)

- [ ] Heading hierarchy skipped (h1 -> h3, no h2)
- [ ] Color used as sole means of conveying information (error shown only by red border)
- [ ] Live regions (`aria-live`) missing for dynamic content that matters to screen reader users (toast notifications, form errors, loading states)
- [ ] Sticky headers/footers covering focused element (failing 2.4.11)
- [ ] Drag-only interactions with no click alternative (failing 2.5.7)
- [ ] Help mechanism position inconsistent across pages (failing 3.2.6)
- [ ] Screen reader content order does not match visual order
- [ ] Mobile: dark mode contrast drops below AA
- [ ] Mobile: focus ring missing on TextInput when keyboard-navigated via Bluetooth keyboard

### Moderate (fix in same sprint)

- [ ] Skip link ("Skip to main content") missing on pages with primary nav
- [ ] `lang` attribute missing on `<html>` (web) or on localized strings (mobile)
- [ ] Link purpose unclear from link text alone ("click here", "read more")
- [ ] Redundant entry not handled in multi-step forms (failing 3.3.7)
- [ ] Motion preferences ignored (`prefers-reduced-motion` on web, `isReduceMotionEnabled` on mobile)

## Web Specifics

- Use semantic HTML first (`<button>` not `<div onClick>`). Only reach for ARIA when no native element fits.
- `focus-visible` for keyboard-only focus rings (`:focus-visible` in Tailwind = `focus-visible:` variant).
- Radix / shadcn primitives are accessibility-first; do not strip ARIA props when wrapping them.
- Test with keyboard-only, then with screen reader (VoiceOver on Mac, NVDA on Windows).
- Tooling: axe DevTools, Lighthouse a11y audit, `@axe-core/react` in dev.

## Mobile Specifics (React Native / Expo)

- SSoT for mobile checks: `frontend/react-native-review-checklist.md` (M1-M6).
- Every `Pressable` / `TouchableOpacity` needs `accessibilityRole` and `accessibilityLabel`.
- `accessibilityState` for toggles, selected items, disabled.
- Use `AccessibilityInfo.isScreenReaderEnabled()` for conditional behavior.
- Touch targets: Blueprint default `min-h-11 min-w-11` (44x44) via NativeWind.
- Never announce visual-only info (loading spinners) without `accessibilityLiveRegion`.
- Dark mode contrast verified in both OS themes (not only app theme).

## Related

- `frontend/accessibility-baseline.md` — quick Pareto checklist (load always)
- `frontend/touch-target-minimum.md` — 44x44 rule with NativeWind classes
- `frontend/react-native-review-checklist.md` — mobile review SSoT (M1-M6)
- `~/.claude/skills/accessibility/` — implementation skill (ARIA patterns, keyboard, screen reader)
- `~/.claude/rules/a11y-enforcement.md` — edit-time enforcement rule
