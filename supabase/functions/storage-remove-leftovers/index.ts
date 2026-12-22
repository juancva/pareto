import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isNotAuthorized } from "../_shared/is-not-authorized.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError } from "../_shared/track-error.ts";

const SOURCE = "storage-remove-leftovers";
const trackError = makeTrackError(SOURCE, createServiceClient());

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return envelopeError("unauthorized", "Missing Authorization header", 401);

  const caller = createAuthClient(authHeader);
  const { data: leftovers, error } = await caller.rpc("get_leftover_uploads");
  if (error) {
    if (isNotAuthorized(error)) return envelopeError("forbidden", "Not authorized.", 403);
    await trackError("get_leftover_uploads RPC failed", { error: error.message, code: error.code });
    return envelopeError("unexpected", "An unexpected error occurred.", 500);
  }

  const failedBuckets: string[] = [];
  for (const [bucket, files] of Map.groupBy(leftovers, (file) => file.bucket)) {
    const { error: removeError } = await caller.storage
      .from(bucket)
      .remove(files.map((file) => file.storage_path));
    if (!removeError) continue;
    failedBuckets.push(bucket);
    await trackError("leftover files were not removed", { bucket, error: removeError.message });
  }
  return envelopeOk({ failed_buckets: failedBuckets });
}

if (!Deno.env.get("STORAGE_REMOVE_LEFTOVERS_TEST")) {
  Deno.serve(handler);
}
