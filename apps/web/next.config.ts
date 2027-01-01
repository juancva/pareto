import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";
import { withPostHogConfig } from "@posthog/nextjs-config";
import { brand } from "./lib/brand";
import { readTurnstileSiteKey, TURNSTILE_ORIGIN } from "./lib/auth/turnstile";
import { readLocalTools } from "./lib/dev-toolbar/local-tools";
import { toolbarPlace } from "./lib/dev-toolbar/place";
import { LEGAL_SLUGS, legalPath } from "./lib/legal/legal-pages";
import { readPostHogConfig } from "./lib/observability/posthog-config";
import { INVITATION_ROUTE } from "./lib/routes";
import { namesProject, readProductionRef } from "./lib/supabase/production-ref";
import { findUnfinishedSetup } from "./lib/unfinished-setup";

if (process.env.VERCEL_ENV === "preview") {
  const production = readProductionRef(readFileSync("../../supabase/config.toml", "utf8"));
  if (production && namesProject(process.env.NEXT_PUBLIC_SUPABASE_URL, production)) {
    throw new Error(
      `This preview uses the production database (${production}). In Vercel, give NEXT_PUBLIC_SUPABASE_URL and the keys of another Supabase project to Preview.`,
    );
  }
}

if (
  process.env.TEST_USER_SIGN_IN !== undefined &&
  process.env.NODE_ENV !== "development" &&
  process.env.VERCEL_ENV !== "preview"
) {
  throw new Error(
    "TEST_USER_SIGN_IN opens the session of a test user without a password, so a production build stops. In Vercel, keep it in Preview only.",
  );
}

if (process.env.VERCEL_ENV === "production") {
  const turnstileSiteKey = readTurnstileSiteKey();
  const unfinished = findUnfinishedSetup("../..", { brand, turnstileSiteKey });
  if (unfinished.length > 0) {
    throw new Error(
      `This project is not ready for production. Change what still comes from the template:\n- ${unfinished.join("\n- ")}`,
    );
  }
}

const toolbar = toolbarPlace();
const appMayFrameItself = toolbar !== null || process.env.VERCEL_ENV === "preview";

const securityHeaders = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Frame-Options", value: appMayFrameItself ? "SAMEORIGIN" : "DENY" },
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
    // Next.js hydration scripts need 'unsafe-inline' without nonces.
    key: "Content-Security-Policy",
    value: (() => {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
      const connectSrc = ["'self'", supabaseUrl, supabaseUrl.replace(/^http/, "ws")];
      const scriptSrc = [
        "'self'",
        "'unsafe-inline'",
        ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : []),
      ];
      const imgSrc = ["'self'", "data:", "blob:", supabaseUrl];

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
        `font-src 'self' ${supabaseUrl}`,
        "worker-src 'self' blob:",
        "object-src 'none'",
        `frame-ancestors ${appMayFrameItself ? "'self'" : "'none'"}`,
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

const toolbarEnv = {
  DEV_TOOLBAR_PLACE: toolbar ?? "",
  ...(toolbar === "local" && readLocalTools(readFileSync("../../supabase/config.toml", "utf8"))),
};

const buildId = process.env.NEXT_PUBLIC_BUILD_ID ?? randomUUID();

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false, useOffline: true },
  env: { NEXT_PUBLIC_BUILD_ID: buildId, VERCEL_ENV: process.env.VERCEL_ENV, ...toolbarEnv },
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: {
    root: resolve("../.."),
  },
  typescript: { ignoreBuildErrors: process.env.TYPES_CHECKED_IN_ANOTHER_JOB === "true" },
  async redirects() {
    return [
      ...LEGAL_SLUGS.map((slug) => ({
        source: `/${slug}`,
        destination: legalPath(slug),
        permanent: true,
      })),
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: INVITATION_ROUTE,
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/email-font.woff2",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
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
