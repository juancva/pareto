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

// Strict CORS enforcement applies whenever ENV is NOT explicitly "development".
// This prevents forks deployed to staging/preview without setting ENV=production
// from silently bypassing origin checks. Only local development (ENV=development)
// is exempt; every other environment (production, staging, preview, unset) must
// declare ALLOWED_ORIGINS or the function will refuse to start.
if (!ALLOWED_ORIGINS.length && Deno.env.get("ENV") !== "development") {
  throw new Error(
    "ALLOWED_ORIGINS must be set when ENV is not 'development'. " +
      "Set ALLOWED_ORIGINS to a comma-separated list of allowed origins, " +
      "or set ENV=development for local development.",
  );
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
