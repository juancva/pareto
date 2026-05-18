/**
 * Single source of truth for marketing branding and the public-route allowlist
 * consumed by `lib/supabase/proxy.ts`.
 *
 * IMPORTANT: keep this file free of cookie/server imports. It is imported by
 * the proxy edge runtime — any transitive impure import will break the build.
 */

export const MARKETING_LOGO = {
  url: "/",
  title: "Pareto",
} as const;

/**
 * Marketing routes registry. Single map that drives the proxy public-route
 * allowlist. Add a route here when you ship a new marketing page so the auth
 * proxy lets it through unauthenticated.
 *
 * Example:
 *   features: { path: "/features", label: "Features" },
 *
 * Empty by default. The home (`/`) and `/legal/*` are always public via
 * explicit entries in `lib/supabase/proxy.ts`.
 */
export const MARKETING_ROUTES: Record<string, { path: string; label: string }> = {};

/**
 * Public route prefixes for marketing pages. Imported by `lib/supabase/proxy.ts`
 * so the auth allowlist stays in lockstep with the marketing SSoT.
 *
 * WARNING: the proxy uses prefix-match. Adding `/docs` here makes EVERY
 * descendant public (`/docs/anything`, `/docs/admin/secret`, etc). Do not add
 * a prefix that could collide with a future authenticated route.
 */
export const MARKETING_PUBLIC_PREFIXES: readonly string[] = Object.values(MARKETING_ROUTES).map(
  (r) => r.path,
);

export const MARKETING_LEGAL_LINKS = [
  { name: "Terms of Service", href: "/legal/terms" },
  { name: "Privacy Policy", href: "/legal/privacy" },
] as const;

/**
 * Static copyright year. Bump manually on January rollover (one line edit
 * per year beats shipping a dynamic layout for a string that changes annually).
 */
export const MARKETING_COPYRIGHT_YEAR = 2026;
