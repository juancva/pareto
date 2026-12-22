---
ID: ADR-0050
TITLE: React Native Adoption and Technology Choices
AI_CONTEXT: Load when adding mobile support, choosing RN libraries, or deciding on code sharing strategy between web and mobile
DEPENDENCIES:
  [
    "decisions/0051-monorepo-turborepo-pnpm-workspaces.md",
    "decisions/0052-universal-code-sharing-patterns.md",
  ]
TECH: [react-native, expo]
---

# ADR-0050: React Native Adoption and Technology Choices

> **Amendment (2026-04-10):** Originally written for SDK 53. Pareto upgraded to SDK 55. See AGENTS.md.

## Status

Superseded by 0137 (accepted 2026-04-01)

## Context

Pareto is a forkable boilerplate. Adding mobile support at the auth-only stage means every future feature is built universal from the start. Retrofitting mobile later is painful: screen flows, navigation, storage, and platform-specific UI all need reworking. Early adoption lets the template ship web + mobile as a single fork target.

## Decision

Adopt **Expo SDK 53** (New Architecture default, managed workflow) for React Native.

**Navigation:** Expo Router v4 (file-based routing). Same mental model as Next.js App Router, reducing cognitive overhead for developers already familiar with the web side.

**UI layer:** react-native-reusables + NativeWind v4. This follows the shadcn philosophy on mobile: copy-paste primitives, full control, no runtime dependency on a component library.

### Rejected alternatives

| Alternative             | Reason rejected                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Solito (shared screens) | Screens diverge too much between Radix (web) and RN native primitives. Shared code belongs in `packages/`, not in screen components.              |
| gluestack-ui            | More opinionated, less control than the copy-paste model. Harder to customize without fighting the library.                                       |
| Bare RN (no Expo)       | Managed workflow covers 95% of use cases. Expo provides OTA updates, EAS builds, and config plugins that a boilerplate should include by default. |

## Consequences

- Each platform owns its UI components: `apps/web/components/ui/` (shadcn) and `apps/mobile/components/ui/` (react-native-reusables). No `packages/ui` shared package.
- Shared code is logic only: hooks, utils, types, validators, DB client.
- Contributors need Expo CLI and a simulator/emulator (or Expo Go) for mobile development.
- Future features must consider both platforms during design. The design-first workflow applies to mobile screens as well.
