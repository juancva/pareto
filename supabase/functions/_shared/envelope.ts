const JSON_HEADERS = { "Content-Type": "application/json" };

export function envelopeOk(data: unknown): Response {
  return new Response(JSON.stringify({ data, error: null }), {
    status: 200,
    headers: JSON_HEADERS,
  });
}

export function envelopeError(code: string, message: string, status: number): Response {
  return new Response(JSON.stringify({ data: null, error: { code, message } }), {
    status,
    headers: JSON_HEADERS,
  });
}

export const envelopeUnexpected = (): Response =>
  envelopeError("unexpected", "An unexpected error occurred.", 500);
