import { corsHeaders } from "./cors.ts";

function jsonHeaders(origin?: string | null): HeadersInit {
  return {
    "Content-Type": "application/json",
    ...(origin !== undefined ? corsHeaders(origin) : {}),
  };
}

export function envelopeOk(data: unknown, init?: { origin?: string | null }): Response {
  return new Response(JSON.stringify({ data, error: null }), {
    status: 200,
    headers: jsonHeaders(init?.origin),
  });
}

export function envelopeError(
  code: string,
  message: string,
  status: number,
  init?: { origin?: string | null },
): Response {
  return new Response(
    JSON.stringify({
      data: null,
      error: { code, message },
    }),
    {
      status,
      headers: jsonHeaders(init?.origin),
    },
  );
}
