# Fork Checklist: Mobile App

Update every field in this checklist before the first EAS build. Shipping with Blueprint defaults (`com.blueprint.mobile`, `blueprint://`) causes App Store rejection, Play Store conflicts, and broken OAuth deep links.

## The fork checklist

Update all of these in `apps/mobile/app.json`:

```jsonc
// BAD: Blueprint defaults left in place — App Store will reject, deep links will break
{
  "expo": {
    "name": "Blueprint",
    "slug": "blueprint-mobile",
    "scheme": "blueprint",
    "ios": { "bundleIdentifier": "com.blueprint.mobile" },
    "android": { "package": "com.blueprint.mobile" }
  }
}
```

```jsonc
// GOOD: all identifiers changed to match your product
{
  "expo": {
    "name": "My App",
    "slug": "my-app",
    "scheme": "myapp",
    "ios": { "bundleIdentifier": "com.mycompany.myapp" },
    "android": { "package": "com.mycompany.myapp" }
  }
}
```

| Field | Blueprint default | Where |
|-------|-----------------|-------|
| `expo.name` | `"Blueprint"` | App name on device home screen |
| `expo.slug` | `"blueprint-mobile"` | EAS project slug (must be unique) |
| `expo.owner` | `"blueprint-owner"` | EAS account owner |
| `expo.scheme` | `"blueprint"` | Deep link scheme (`blueprint://`) |
| `expo.ios.bundleIdentifier` | `"com.blueprint.mobile"` | App Store identifier |
| `expo.android.package` | `"com.blueprint.mobile"` | Play Store package name |
| Brand color | `"#208AEF"` | `android.adaptiveIcon.backgroundColor` + splash `backgroundColor` |

## The `_fork_checklist` convention

Blueprint embeds the checklist in `app.json` itself via `extra._fork_checklist`:

```jsonc
// apps/mobile/app.json
{
  "expo": {
    "extra": {
      "_fork_checklist": "Change: owner, slug, scheme, bundleIdentifier, package, name, brand color (#208AEF in backgroundColor fields above)"
    }
  }
}
```

This field has no runtime effect. It exists as an in-place reminder for fork authors. When forking, remove or update this field.

## Post-rename steps

After updating `app.json`:

1. Create a new EAS project: `eas project:create` (uses `slug` and `owner`)
2. Update `eas.json` if project-specific build settings change
3. Update `apps/mobile/.env.local` with new Supabase credentials
4. Replace placeholder assets in `assets/images/` (icon, splash, adaptive icon)
5. Register the new bundle identifier / package name in Apple Developer + Google Play Console

## When NOT to apply

- Internal test builds (Expo Go, local dev) do not need a unique bundle identifier. Only pre-production EAS builds and store submissions require all fields updated.

## Rules

- Never ship with `com.blueprint.mobile` as bundle identifier: App Store will reject it
- `slug` must be unique per EAS project: duplicate slugs cause build conflicts
- `scheme` must match the OAuth redirect URI registered in Supabase Auth settings for deep link sign-in
- Update brand color in ALL three places: `adaptiveIcon.backgroundColor`, splash `backgroundColor` (Android), and any hardcoded icon assets

## See also

- `frontend/expo-dev-client-vs-go` (EAS build profiles and runtime selection)
- `frontend/expo-router-patterns` (deep linking config and OAuth callback)
- `frontend/expo-app-src-layout` (src/ layout convention the fork must preserve)
- `docs/product/fork-checklist-ui-copy.md` (web counterpart: UI copy and nav labels)
