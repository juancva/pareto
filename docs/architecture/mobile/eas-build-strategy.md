---
TITLE: EAS Build Strategy
AI_CONTEXT: Load when configuring Expo Application Services builds and deployments.
DEPENDENCIES: []
TECH: [expo, react-native]
---

# EAS Build Strategy

Expo Application Services (EAS) manages native builds and over-the-air (OTA) updates.

## Build Profiles

Defined in `eas.json` at the mobile app root.

| Profile       | Purpose                        | Distribution                                      | Runtime                           |
| ------------- | ------------------------------ | ------------------------------------------------- | --------------------------------- |
| `development` | Local dev with Expo Dev Client | Internal                                          | Debug, connects to local Supabase |
| `preview`     | QA testing on real devices     | Internal (TestFlight / Firebase App Distribution) | Staging Supabase project          |
| `production`  | App Store / Play Store release | Store                                             | Production Supabase project       |

## Environment Variables

Each profile maps to a different `.env` file via `eas.json` env overrides:

- `development`: `EXPO_PUBLIC_SUPABASE_URL` points to `127.0.0.1:54321`
- `preview`: points to staging Supabase project
- `production`: points to production Supabase project

Prefix convention: `EXPO_PUBLIC_*` for client-exposed values (mirrors Next.js `NEXT_PUBLIC_*`).

## OTA Updates

`expo-updates` enables JavaScript-only changes without a new store submission.

- Channel mapping: `preview` profile uses `preview` channel, `production` uses `production` channel
- Critical native changes (new native modules, SDK upgrade) require a full EAS Build
- JS-only changes (UI, logic, styles) deploy via `eas update --channel production`
- Rollback: `eas update:rollback --channel production` reverts to previous update

## Build Triggers

- `development`: manual, on-demand (`eas build --profile development`)
- `preview`: on push to `dev` branch (CI via GitHub Actions)
- `production`: manual trigger after QA approval on `main` branch
