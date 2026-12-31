import { envelopeError } from "./envelope.ts";
import { hasSecretKey } from "./supabase-client.ts";
import { type makeTrackError, trackOncePerMinute } from "./track-error.ts";

export function refuseWithoutSecretKey(
  req: Request,
  source: string,
  trackError: ReturnType<typeof makeTrackError>,
): Response | null {
  if (hasSecretKey(req)) return null;
  if (req.headers.has("apikey")) {
    trackOncePerMinute(
      `${source}:unauthorized`,
      trackError,
      "a call with a wrong key was refused: if the database sent it, check secret_key in the Vault",
      {},
    );
  }
  return envelopeError("unauthorized", "Unauthorized", 401);
}
