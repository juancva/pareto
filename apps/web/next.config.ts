import type { NextConfig } from "next";
import { withPostHogConfig } from "@posthog/nextjs-config";
import { ADMIN_ROUTES } from "./lib/routes";

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), browsing-topics=(), payment=(), usb=(), interest-cohort=(), sensors=()",
  },
  { key: "X-XSS-Protection", value: "0" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    // TODO: Upgrade to nonce-based CSP when Next.js supports it natively.
    // 'unsafe-inline' is required for Next.js hydration scripts and Tailwind styles.
    // Forks must extend CSP when adding: social auth (img-src avatar domains),
    // web fonts (font-src CDN), or external media (media-src).
    key: "Content-Security-Policy",
    value: (() => {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
      const connectSrc = ["'self'", "https://*.supabase.co", "wss://*.supabase.co"];
      const scriptSrc = [
        "'self'",
        "'unsafe-inline'",
        ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
      ];
      const imgSrc = ["'self'", "data:", "blob:", "https://*.supabase.co"];

      // Local dev Supabase (http://127.0.0.1:54321) is not covered by *.supabase.co
      // Must add both http:// (REST/auth) and ws:// (Realtime WebSocket) — they are distinct CSP schemes.
      if (supabaseUrl && !supabaseUrl.includes(".supabase.co")) {
        connectSrc.push(supabaseUrl);
        connectSrc.push(supabaseUrl.replace(/^http/, "ws"));
        imgSrc.push(supabaseUrl);
      }

      // PostHog domains (only when observability is configured)
      if (process.env.NEXT_PUBLIC_POSTHOG_HOST) {
        connectSrc.push(
          process.env.NEXT_PUBLIC_POSTHOG_HOST,
          "https://*.posthog.com",
          "https://*.i.posthog.com",
        );
        scriptSrc.push(
          process.env.NEXT_PUBLIC_POSTHOG_HOST,
          "https://*.posthog.com",
          "https://*.i.posthog.com",
        );
      }

      return [
        "default-src 'self'",
        `script-src ${scriptSrc.join(" ")}`,
        "style-src 'self' 'unsafe-inline'",
        `connect-src ${connectSrc.join(" ")}`,
        `img-src ${imgSrc.join(" ")}`,
        "font-src 'self'",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "frame-ancestors 'none'",
        // form-action: block credential theft via injected <form action="evil.com">
        // base-uri: block <base href="evil.com"> redirecting all relative URLs
        "form-action 'self'",
        "base-uri 'self'",
      ].join("; ");
    })(),
  },
];

const nextConfig: NextConfig = {
  turbopack: {
    root: "../..",
  },
  async redirects() {
    return [
      {
        source: ADMIN_ROUTES.auditLogLegacy,
        destination: ADMIN_ROUTES.auditLogs,
        permanent: true,
      },
      {
        source: `${ADMIN_ROUTES.auditLogLegacy}/`,
        destination: ADMIN_ROUTES.auditLogs,
        permanent: true,
      },
      {
        source: ADMIN_ROUTES.root,
        destination: ADMIN_ROUTES.users,
        permanent: false,
      },
      {
        source: "/portal/account",
        destination: "/account",
        permanent: true,
      },
      {
        source: "/admin/account",
        destination: "/account",
        permanent: true,
      },
      {
        source: "/terms",
        destination: "/legal/terms",
        permanent: true,
      },
      {
        source: "/privacy",
        destination: "/legal/privacy",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

const hasPostHogBuildConfig = !!process.env.POSTHOG_API_KEY && !!process.env.POSTHOG_PROJECT_ID;

export default hasPostHogBuildConfig
  ? withPostHogConfig(nextConfig, {
      personalApiKey: process.env.POSTHOG_API_KEY!,
      projectId: process.env.POSTHOG_PROJECT_ID!,
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
      sourcemaps: {
        enabled: true,
        deleteAfterUpload: true,
      },
    })
  : nextConfig;
