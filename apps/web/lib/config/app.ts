/**
 * App-level configuration toggles.
 *
 * Centralizes feature flags that vary per-fork (email confirmation, onboarding,
 * default routes). Change here instead of hunting across files.
 */
export const appConfig = {
  /** Require email confirmation after sign-up (Supabase "Confirm email" setting). */
  requireEmailConfirmation: false,

  /** Route to redirect after successful login. */
  defaultAuthenticatedRoute: "/portal/dashboard",

  /** Route to redirect after sign-up (before email confirmation if enabled). */
  postSignUpRoute: "/sign-up-success",

  /** Show onboarding wizard after first login. No consumers yet; wired when onboarding feature lands. */
  enableOnboarding: false,

  /** Enable the admin panel routes (/admin/*). No consumers yet; wired when route guard feature lands. */
  enableAdmin: true,
} as const;
