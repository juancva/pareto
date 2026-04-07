/** Environment detection for observability gating. */
import { env as validatedEnv } from "@/lib/env";

export type ObsEnvironment = "development" | "preview" | "production";

const isServer = typeof window === "undefined";

/**
 * Detect current deployment environment.
 * Client: hostname check. Server: VERCEL_ENV or NODE_ENV.
 */
export function getEnvironment(): ObsEnvironment {
  if (!isServer) {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") return "development";
  }

  const vercelEnv = process.env.VERCEL_ENV; // 'production' | 'preview' | 'development'
  if (vercelEnv === "preview") return "preview";
  if (vercelEnv === "production") return "production";

  if (process.env.NODE_ENV === "production") return "production";
  return "development";
}

/**
 * Whether observability (error tracking, event capture) should fire.
 * OFF by default in localhost — opt-in via NEXT_PUBLIC_OBSERVABILITY_ENABLED=true.
 * Always ON in preview and production.
 */
export function isObservabilityEnabled(): boolean {
  const env = getEnvironment();
  if (env !== "development") return true;
  return validatedEnv.NEXT_PUBLIC_OBSERVABILITY_ENABLED === true;
}
