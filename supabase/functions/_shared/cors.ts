/**
 * Centralized CORS module for all Edge Functions.
 * Origin whitelisting from ALLOWED_ORIGINS env var. Never wildcards.
 */

const ALLOWED_ORIGINS =
  Deno.env
    .get("ALLOWED_ORIGINS")
    ?.split(",")
    .map((o) => o.trim())
    .filter(Boolean) ?? [];

if (!ALLOWED_ORIGINS.length && Deno.env.get("ENV") === "production") {
  throw new Error("ALLOWED_ORIGINS must be set in production");
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const isAllowed = origin != null && ALLOWED_ORIGINS.includes(origin);

  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (isAllowed) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}
