/**
 * Shared type for Edge Function response envelopes used by the storage adapters.
 * Mirrors the `{ data, error }` contract from supabase/response-envelope standard.
 */
export type EdgeFunctionEnvelope<T> = {
  data?: T;
  error?: { code: string; message: string };
} | null;
