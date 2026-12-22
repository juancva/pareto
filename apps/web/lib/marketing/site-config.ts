export const MARKETING_LOGO = {
  url: "/",
  title: "Pareto",
} as const;

export const MARKETING_ROUTES: Record<string, { path: string; label: string }> = {};

// WHY: the proxy matches by prefix, so every child path also becomes public.
export const MARKETING_PUBLIC_PREFIXES: readonly string[] = Object.values(MARKETING_ROUTES).map(
  (r) => r.path,
);

export const MARKETING_LEGAL_LINKS = [
  { name: "Terms of Service", href: "/legal/terms" },
  { name: "Privacy Policy", href: "/legal/privacy" },
] as const;

export const MARKETING_COPYRIGHT_YEAR = 2026;
