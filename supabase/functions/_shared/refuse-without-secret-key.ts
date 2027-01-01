import { envelopeError } from "./envelope.ts";
import { hasSecretKey } from "./supabase-client.ts";
import { type LogError, logOncePerMinute } from "./log-error.ts";

export function refuseWithoutSecretKey(req: Request, logError: LogError): Response | null {
  if (hasSecretKey(req)) return null;
  if (req.headers.get("apikey")) {
    logOncePerMinute(
      "unauthorized",
      logError,
      "a call with a wrong key was refused: if the database sent it, check secret_key in the Vault",
      {},
    );
  }
  return envelopeError("unauthorized", "Unauthorized", 401);
}
