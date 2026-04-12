# Expo Dev Client vs Expo Go

No fixed default. Choose based on what the feature needs: Expo Go for UI iteration, Dev Client when native modules are involved.

## Decision Matrix

| Scenario | Runtime | Why |
|----------|---------|-----|
| UI prototyping, layout, NativeWind | Expo Go | Zero setup, instant QR scan |
| Onboarding new contributors | Expo Go | No EAS build needed |
| RevenueCat, in-app purchases | Dev Client | Native StoreKit/Billing APIs required |
| Push notifications (APNs/FCM) | Dev Client | Native registration required |
| expo-secure-store advanced | Dev Client | Native keychain access |
| Custom native modules | Dev Client | Not prebundled in Expo Go |
| Auth flow end-to-end | Dev Client | expo-secure-store for session |
| CI/CD pipeline (EAS) | Dev Client | Always |
| Production / staging builds | Dev Client | Always |

## Progression (typical workflow)

1. Start with Expo Go for screen design and navigation
2. When you add a native dependency (RevenueCat, push, etc.), generate a Dev Client build once
3. Continue iterating with Dev Client (same hot reload speed)
4. Only rebuild Dev Client when adding/removing native modules

## Package Scripts

```json
{
  "start:go": "expo start",
  "start:dev": "expo start --dev-client"
}
```

## Setting Up Dev Client

```bash
# One-time per platform
eas build --platform ios --profile development
eas build --platform android --profile development
```

`eas.json` exact build profiles in Blueprint:

```jsonc
// apps/mobile/eas.json
{
  "cli": { "version": ">= 18.0.0" },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "ios": { "simulator": true }  // iOS Simulator -- no device signing needed
    },
    "preview": {
      "distribution": "internal"    // real device, TestFlight / internal track
    },
    "production": {}                 // App Store / Play Store
  },
  "submit": { "production": {} }
}
```

| Profile | Simulator | Distribution | Use |
|---------|-----------|--------------|-----|
| `development` | iOS only | Internal | Daily dev with native modules |
| `preview` | No | Internal | Stakeholder / QA testing |
| `production` | No | Store | App store submission |

## RevenueCat in Expo Go

RevenueCat SDK auto-detects Expo Go and switches to **Preview API Mode**: paywall UI renders, but no real purchases execute. Useful for paywall design iteration only. Never test purchase flows in Expo Go.

## Rules

- Never test auth, payments, or secure storage in Expo Go
- Never merge a PR that assumes Expo Go for features using native modules
- CI always targets Dev Client builds via EAS
- When adding a native dependency, run `npx expo-doctor` to verify compatibility
