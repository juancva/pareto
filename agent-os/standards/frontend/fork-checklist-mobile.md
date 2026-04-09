# Fork Checklist: Mobile App

Fields that must be changed when forking Blueprint's mobile app. Each item is unique to the fork -- leaving Blueprint defaults causes app store rejections and broken deep links.

## The fork checklist

Update all of these in `apps/mobile/app.json`:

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

## Related

- Web fork checklist: `docs/product/fork-checklist-ui-copy.md`
- EAS build profiles: `frontend/expo-dev-client-vs-go`
- Deep linking config: `frontend/expo-router-patterns` (Deep linking section)

## Rules

- Never ship with `com.blueprint.mobile` as bundle identifier -- App Store will reject it
- `slug` must be unique per EAS project -- duplicate slugs cause build conflicts
- `scheme` must match the OAuth redirect URI registered in Supabase Auth settings for deep link sign-in
- Update brand color in ALL three places: `adaptiveIcon.backgroundColor`, splash `backgroundColor` (Android), and any hardcoded icon assets
