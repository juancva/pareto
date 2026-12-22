export type EdgeFunctionEnvelope<T> = {
  data?: T;
  error?: { code: string; message: string };
} | null;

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
