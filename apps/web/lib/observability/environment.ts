import { env } from "@/lib/env";

export type ObsEnvironment = "development" | "preview" | "production";

const THIS_MACHINE = ["localhost", "127.0.0.1"];

function currentHost(): string {
  const isServer = typeof window === "undefined";
  return isServer ? new URL(env.NEXT_PUBLIC_SITE_URL).hostname : window.location.hostname;
}

export function getEnvironment(): ObsEnvironment {
  if (THIS_MACHINE.includes(currentHost())) return "development";
  if (process.env.VERCEL_ENV === "preview") return "preview";
  return process.env.NODE_ENV === "production" ? "production" : "development";
}

export function isObservabilityEnabled(): boolean {
  return getEnvironment() !== "development" || env.NEXT_PUBLIC_OBSERVABILITY_ENABLED === true;
}
