const ALLOWED_ORIGINS =
  Deno.env
    .get("ALLOWED_ORIGINS")
    ?.split(",")
    .map((o) => o.trim())
    .filter(Boolean) ?? [];

if (!ALLOWED_ORIGINS.length && Deno.env.get("ENV") !== "development") {
  throw new Error(
    "ALLOWED_ORIGINS must be set when ENV is not 'development'. " +
      "Set ALLOWED_ORIGINS to a comma-separated list of allowed origins, " +
      "or set ENV=development for local development.",
  );
}

function corsHeaders(origin: string | null): Record<string, string> {
  const isAllowed = origin != null && ALLOWED_ORIGINS.includes(origin);

  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Expose-Headers": "Retry-After",
  };
  if (isAllowed) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

export function allowBrowsers(
  handler: (req: Request) => Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    const headers = corsHeaders(req.headers.get("Origin"));
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const response = await handler(req);
    for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
    return response;
  };
}
