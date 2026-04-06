/**
 * Single source of truth for marketing (public) nav, footer, branding, and
 * the public-route allowlist consumed by `lib/supabase/proxy.ts`.
 *
 * IMPORTANT: keep this file free of cookie/server imports. It is imported by
 * the proxy edge runtime — any transitive impure import will break the build.
 */

export const MARKETING_LOGO = {
  url: "/",
  title: "Blueprint",
} as const;

/**
 * Marketing routes registry. Single map that drives:
 *   - MARKETING_PRIMARY_NAV (header)
 *   - MARKETING_FOOTER_SECTIONS (footer Product/Resources columns)
 *   - MARKETING_PUBLIC_PREFIXES (proxy allowlist)
 *
 * Adding a new route here is the only edit needed; nav, footer, and proxy
 * derive from it. Keep `path` as a top-level prefix (no nested segments).
 */
export const MARKETING_ROUTES = {
  features: { path: "/features", label: "Features", group: "product" },
  pricing: { path: "/pricing", label: "Pricing", group: "product" },
  docs: { path: "/docs", label: "Docs", group: "product" },
  changelog: { path: "/changelog", label: "Changelog", group: "resources" },
  support: { path: "/support", label: "Support", group: "resources" },
} as const;

export type MarketingRouteKey = keyof typeof MARKETING_ROUTES;

const routesByGroup = (group: "product" | "resources") =>
  (Object.values(MARKETING_ROUTES) as ReadonlyArray<(typeof MARKETING_ROUTES)[MarketingRouteKey]>)
    .filter((r) => r.group === group)
    .map((r) => ({ name: r.label, href: r.path }));

export const MARKETING_PRIMARY_NAV = (["features", "pricing", "docs"] as const).map((key) => ({
  title: MARKETING_ROUTES[key].label,
  url: MARKETING_ROUTES[key].path,
}));

export const MARKETING_FOOTER_SECTIONS = [
  { title: "Product", links: routesByGroup("product") },
  // Add GitHub when forking: push { name: "GitHub", href: "https://github.com/<org>/<repo>" }
  { title: "Resources", links: routesByGroup("resources") },
];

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

/**
 * Social platforms supported by the marketing footer. The literal union is
 * derived from this array so adding a platform without registering its icon
 * is a TypeScript error in `components/marketing/social-icon.tsx`.
 *
 * Template defaults: visible but disabled (render as static spans, not links).
 * When forking: set `disabled: false` and replace `href` with your real URL.
 * If interactive, the wrapper must use `min-h-11 min-w-11` for WCAG 2.5.8.
 */
export const MARKETING_SOCIAL_LINKS = [
  { platform: "instagram", label: "Instagram", href: "#", disabled: true },
  { platform: "facebook", label: "Facebook", href: "#", disabled: true },
  { platform: "twitter", label: "Twitter", href: "#", disabled: true },
  { platform: "linkedin", label: "LinkedIn", href: "#", disabled: true },
] as const;

export type SocialPlatform = (typeof MARKETING_SOCIAL_LINKS)[number]["platform"];

export const MARKETING_LEGAL_LINKS = [
  { name: "Terms of Service", href: "/legal/terms" },
  { name: "Privacy Policy", href: "/legal/privacy" },
] as const;

export const MARKETING_DESCRIPTION =
  "Pareto boilerplate for Next.js + Supabase apps. The 20% that covers 80% of what you need.";

/**
 * Community and support channel links. Used by the /support page help1 block.
 *
 * Template defaults: placeholder URLs. When forking, replace with real links.
 * See docs/product/fork-checklist-ui-copy.md → Support channels section.
 */
export const MARKETING_SUPPORT_CHANNELS = {
  // TODO(fork): replace with your Discord invite URL
  discord: { label: "Discord", href: "https://discord.gg/your-server", disabled: true },
  // TODO(fork): replace with your GitHub Discussions URL
  githubDiscussions: {
    label: "GitHub Discussions",
    href: "https://github.com/your-org/blueprint/discussions",
    disabled: true,
  },
  // TODO(fork): replace with your GitHub Issues URL
  githubIssues: {
    label: "GitHub Issues",
    href: "https://github.com/your-org/blueprint/issues",
    disabled: true,
  },
} as const;

/**
 * Static copyright year. Bump manually on January rollover (one line edit
 * per year beats shipping a dynamic layout for a string that changes annually).
 */
export const MARKETING_COPYRIGHT_YEAR = 2026;
