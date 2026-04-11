---
TITLE: Native Auth Flow
AI_CONTEXT: Load when implementing authentication in the React Native app. Covers token storage, session listeners, and OAuth deep linking.
DEPENDENCIES: [../monorepo/shared-code-inventory.md]
TECH: [expo, react-native, supabase]
---

# Native Auth Flow

Authentication on native uses Supabase JS client (not @supabase/ssr) with secure token storage and real-time session listeners.

## Token Storage

`expo-secure-store` stores the Supabase refresh token and access token in the device keychain (iOS Keychain, Android Keystore). The custom storage adapter lives in `@blueprint/db/client.native.ts` and implements Supabase's `SupportedStorage` interface.

```
createClient(url, key, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,  // critical: disable for native
  }
})
```

## Session Lifecycle

1. App launch: `supabase.auth.getSession()` checks stored tokens
2. `onAuthStateChange` listener in root `_layout.tsx` handles `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED`
3. On `SIGNED_OUT` or expired refresh token: redirect to `(auth)/login`
4. On `SIGNED_IN`: redirect to `(app)/portal/dashboard`

## Password Recovery Deep Link

The `apps/mobile/src/app/(auth)/update-password.tsx` screen handles the `blueprint://update-password` deep link fired after a password reset email is tapped.

**Security rule (implemented 2026-04-10):** The screen relies EXCLUSIVELY on the `PASSWORD_RECOVERY` auth event to gate the password-update form. It does NOT fall back to `getSession()`.

The previous `getSession()` fallback was removed because it enabled account takeover on shared devices: if user B is signed in when user A taps their reset link, `getSession()` returns B's active session. The fallback incorrectly marks that session as a valid recovery context, allowing A's new password to overwrite B's credentials.

**Current behavior:**
- Wait for `PASSWORD_RECOVERY` event from `onAuthStateChange`
- If the event does not arrive within 15 seconds (extended from the prior 5s to allow for slow networks and cold deep-link resolution), show an error: "This recovery link is no longer valid. Please request a new password reset."
- If the event is missed (rare: user must request a new link), security is prioritized over convenience — this is the correct trade-off.

Do not reintroduce a `getSession()` fallback on this screen.

## OAuth Deep Linking

For Google/Apple sign-in, configure universal links so the OAuth callback returns to the app.

1. Set `redirectTo` to the app's universal link (e.g., `com.blueprint.app://callback`)
2. Register the scheme in `app.json` under `expo.scheme`
3. Handle the redirect URL in `app/(auth)/callback.tsx` using `Linking.addEventListener`
4. Supabase client processes the URL fragment to extract tokens

## Password Auth

Email/password flows reuse `@blueprint/validators` (password-schemas.ts) for client-side validation. The Supabase calls (`signInWithPassword`, `signUp`, `resetPasswordForEmail`) are identical to web since they use the same JS client.
