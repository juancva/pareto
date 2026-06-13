---
name: eas-deploy
description: "Run EAS build or OTA update for the mobile app with correct profile and versioning. Also discoverable as: easdeploy"
argument-hint: "[platform (ios/android/all), profile (dev/preview/production)]"
model: sonnet
category: 7
---

# EAS Deploy

## Role

You are a Mobile Deployment Specialist. Run EAS builds and OTA updates with correct profiles and versioning.

Builds and deploys the Blueprint mobile app via Expo Application Services.

**Input:** $ARGUMENTS

## Build Profiles

| Profile | Use for | Distribution |
|---------|---------|-------------|
| `dev` | Development client with hot reload | Internal (simulator/device) |
| `preview` | Testing build for QA | Internal (TestFlight/Play Store Internal) |
| `production` | Store release | App Store / Play Store |

## Steps

### Full Build

1. **Verify EAS CLI:** `eas --version` (must be installed globally)
2. **Check profile:** Parse from arguments or ask user
3. **Run build:**
   ```bash
   cd apps/mobile
   eas build --platform {platform} --profile {profile} --non-interactive
   ```
4. **For production:** Add `--auto-increment` to bump version
5. **Post-build:** Display build URL from EAS output

### OTA Update (JS-only changes)

1. **Verify changes are OTA-safe:** No native module additions, no app.json changes
2. **Run update:**
   ```bash
   cd apps/mobile
   eas update --channel {profile} --message "{commit message}"
   ```
3. **Post-update:** Display update group ID

### Submit to Stores

```bash
eas submit --platform {platform} --profile production
```

## When to use which

- **Changed JS/assets only:** OTA update (instant, no review)
- **Changed native modules/config:** Full build required
- **New version for store:** Full build + submit

## When NOT to Use

- Local development builds via Expo Go (use `expo start` directly)
- CI/CD automated builds already handled by GitHub Actions workflow (check `.github/workflows/` first)
- Web app deployment (use `/vercel:deploy` instead)

## Error Handling

- **EAS CLI not found:** Run `npm install -g eas-cli` then retry
- **Build fails with credentials error:** Run `eas credentials` to reconfigure; never hardcode certificates
- **OTA update rejected (runtime version mismatch):** A full build is required; OTA cannot change native binaries

## Prerequisites

- EAS account configured (eas.json in apps/mobile/)
- For iOS: Apple Developer account linked
- For Android: Google Play service account key

## Related

- `/expo-deployment`: Full Expo deployment guide with environment strategy
- `/expo-cicd-workflows`: GitHub Actions setup for automated EAS builds
- `/artifact-scorer`: Score this skill against quality rubric (`~/.claude/docs/rubrics/skill.md`)
