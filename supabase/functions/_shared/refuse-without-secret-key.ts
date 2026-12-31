import { envelopeError } from "./envelope.ts";
import { hasSecretKey } from "./supabase-client.ts";
import { type makeTrackError, trackOncePerMinute } from "./track-error.ts";

export function refuseWithoutSecretKey(
  req: Request,
  trackError: ReturnType<typeof makeTrackError>,
): Response | null {
  if (hasSecretKey(req)) return null;
  if (req.headers.get("apikey")) {
    trackOncePerMinute(
      "unauthorized",
      trackError,
      "a call with a wrong key was refused: if the database sent it, check secret_key in the Vault",
      {},
    );
  }
  return envelopeError("unauthorized", "Unauthorized", 401);
}
