import { env as validatedEnv } from "@/lib/env";

export type ObsEnvironment = "development" | "preview" | "production";

const isServer = typeof window === "undefined";

export function getEnvironment(): ObsEnvironment {
  if (!isServer) {
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") return "development";
  }

  const vercelEnv = process.env.VERCEL_ENV;
  if (vercelEnv === "preview") return "preview";
  if (vercelEnv === "production") return "production";

  if (process.env.NODE_ENV === "production") return "production";
  return "development";
}

export function isObservabilityEnabled(): boolean {
  const env = getEnvironment();
  if (env !== "development") return true;
  return validatedEnv.NEXT_PUBLIC_OBSERVABILITY_ENABLED === true;
}
