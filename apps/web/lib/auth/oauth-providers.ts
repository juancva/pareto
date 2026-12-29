import { env } from "@/lib/env";

export type OAuthProvider = "apple" | "github";

export const CONFIGURED_PROVIDERS = (env.NEXT_PUBLIC_AUTH_PROVIDERS ?? "")
  .split(",")
  .map((p) => p.trim().toLowerCase())
  .filter((p): p is OAuthProvider => p === "apple" || p === "github");
