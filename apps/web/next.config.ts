import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { NextConfig } from "next";
import { withPostHogConfig } from "@posthog/nextjs-config";
import { readTurnstileSiteKey, TURNSTILE_ORIGIN } from "./lib/auth/turnstile";
import { readPostHogConfig } from "./lib/observability/posthog-config";
import { ADMIN_ROUTES } from "./lib/routes";

if (process.env.VERCEL_ENV === "preview") {
  const config = readFileSync("../../supabase/config.toml", "utf8");
  const production = /^\[remotes\.production\]\n[^[]*?^project_id = "(.+)"/m.exec(config)?.[1];
  if (production && process.env.NEXT_PUBLIC_SUPABASE_URL?.includes(production)) {
    throw new Error(
      `This preview uses the production database (${production}). In Vercel, give NEXT_PUBLIC_SUPABASE_URL and the keys of another Supabase project to Preview.`,
    );
  }
}

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), browsing-topics=(), payment=(), usb=(), accelerometer=(), gyroscope=(), magnetometer=()",
  },
  { key: "X-XSS-Protection", value: "0" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000",
  },
  {
    // Next.js hydration scripts need 'unsafe-inline' until the app uses nonces.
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

      if (supabaseUrl && !supabaseUrl.includes(".supabase.co")) {
        connectSrc.push(supabaseUrl);
        connectSrc.push(supabaseUrl.replace(/^http/, "ws"));
        imgSrc.push(supabaseUrl);
      }

      const posthog = readPostHogConfig();
      if (posthog) {
        const posthogSrc = [posthog.host, "https://*.posthog.com", "https://*.i.posthog.com"];
        connectSrc.push(...posthogSrc);
        scriptSrc.push(...posthogSrc);
      }

      const frameSrc = ["'self'"];
      if (readTurnstileSiteKey()) {
        scriptSrc.push(TURNSTILE_ORIGIN);
        frameSrc.push(TURNSTILE_ORIGIN);
      }

      return [
        "default-src 'self'",
        `script-src ${scriptSrc.join(" ")}`,
        `frame-src ${frameSrc.join(" ")}`,
        "style-src 'self' 'unsafe-inline'",
        `connect-src ${connectSrc.join(" ")}`,
        `img-src ${imgSrc.join(" ")}`,
        "font-src 'self'",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        "base-uri 'self'",
      ].join("; ");
    })(),
  },
];

const STATIC_PAGES_WITH_LIVE_DATA = "/:page(login|sign-up|forgot-password|logout)";

const askTheServerEachTime = {
  key: "Cache-Control",
  value: "private, no-cache",
};

const buildId = process.env.NEXT_PUBLIC_BUILD_ID ?? randomUUID();

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    root: "../..",
  },
  typescript: { ignoreBuildErrors: process.env.TYPES_CHECKED_IN_ANOTHER_JOB === "true" },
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
      {
        source: "/favicon.ico",
        headers: [{ key: "X-Build-Id", value: buildId }],
      },
      {
        source: STATIC_PAGES_WITH_LIVE_DATA,
        headers: [askTheServerEachTime],
      },
      {
        source: "/callback",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
};

const { POSTHOG_API_KEY: personalApiKey, POSTHOG_PROJECT_ID: projectId } = process.env;

export default personalApiKey && projectId
  ? withPostHogConfig(nextConfig, {
      personalApiKey,
      projectId,
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
      sourcemaps: {
        enabled: true,
        deleteAfterUpload: true,
      },
    })
  : nextConfig;
