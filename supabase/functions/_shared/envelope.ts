import { corsHeaders } from "./cors.ts";

export interface EnvelopeError {
  code: string;
  message: string;
}

export interface EnvelopeSuccess<T> {
  data: T;
  error: null;
}

export interface EnvelopeFailure {
  data: null;
  error: EnvelopeError;
}

export type Envelope<T> = EnvelopeSuccess<T> | EnvelopeFailure;

function jsonHeaders(origin?: string | null): HeadersInit {
  return {
    "Content-Type": "application/json",
    ...(origin !== undefined ? corsHeaders(origin) : {}),
  };
}

export function envelopeOk<T>(
  data: T,
  init?: { status?: number; origin?: string | null },
): Response {
  return new Response(JSON.stringify({ data, error: null } satisfies EnvelopeSuccess<T>), {
    status: init?.status ?? 200,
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
    } satisfies EnvelopeFailure),
    {
      status,
      headers: jsonHeaders(init?.origin),
    },
  );
}
