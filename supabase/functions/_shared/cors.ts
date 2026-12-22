const ALLOWED_ORIGINS =
  Deno.env
    .get("ALLOWED_ORIGINS")
    ?.split(",")
    .map((o) => o.trim())
    .filter(Boolean) ?? [];

// WHY: treat an unset ENV as production, so a misconfigured deploy fails closed.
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
