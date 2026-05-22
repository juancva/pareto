/**
 * Shared type for Edge Function response envelopes used by the storage adapters.
 * Mirrors the `{ data, error }` contract from supabase/response-envelope standard.
 */
export type EdgeFunctionEnvelope<T> = {
  data?: T;
  error?: { code: string; message: string };
} | null;

/**
 * Casts a raw EF response to its envelope shape, throws if envelope reports an error.
 * Caller still validates the shape of `envelope.data` when applicable.
 * Returns the envelope (possibly with `data` undefined) so callers can extract `data`.
 */
export function unwrapEnvelopeOrThrow<T>(
  raw: unknown,
  fallbackMessage: string,
): EdgeFunctionEnvelope<T> {
  const envelope = raw as EdgeFunctionEnvelope<T>;
  if (envelope?.error) {
    throw new Error(envelope.error.message ?? fallbackMessage);
  }
  return envelope;
}
