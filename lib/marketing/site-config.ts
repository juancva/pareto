/**
 * Single source of truth for marketing (public) nav, footer, and branding.
 * Consumed by app/(marketing)/layout.tsx and app/(marketing)/page.tsx.
 */

export const MARKETING_LOGO = {
  url: "/",
  alt: "Blueprint logo",
  title: "Blueprint",
} as const;

export const MARKETING_PRIMARY_NAV = [
  { title: "Features", url: "#features" },
  { title: "Pricing", url: "#pricing" },
  { title: "Docs", url: "#docs" },
] as const;

export const MARKETING_FOOTER_SECTIONS = [
  {
    title: "Product",
    links: [
      { name: "Features", href: "#features" },
      { name: "Pricing", href: "#pricing" },
      { name: "Documentation", href: "#docs" },
    ],
  },
  {
    title: "Resources",
    links: [
      { name: "GitHub", href: "https://github.com" },
      { name: "Changelog", href: "#changelog" },
      { name: "Support", href: "#support" },
    ],
  },
] as const;

export const MARKETING_LEGAL_LINKS = [
  { name: "Terms of Service", href: "/legal/terms" },
  { name: "Privacy Policy", href: "/legal/privacy" },
] as const;

export const MARKETING_DESCRIPTION =
  "Pareto boilerplate for Next.js + Supabase apps. The 20% that covers 80% of what you need.";

/**
 * Static copyright year. Bump manually on January rollover (one line edit
 * per year beats shipping a dynamic layout for a string that changes annually).
 */
export const MARKETING_COPYRIGHT_YEAR = 2026;
