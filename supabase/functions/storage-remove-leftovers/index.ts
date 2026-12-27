import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { isNotAuthorized } from "../_shared/is-not-authorized.ts";
import { createAuthClient, createServiceClient } from "../_shared/supabase-client.ts";
import { makeTrackError } from "../_shared/track-error.ts";

const SOURCE = "storage-remove-leftovers";
const MAX_BATCHES = 10;
const trackError = makeTrackError(SOURCE, createServiceClient());

const keyOf = (file: { bucket: string; storage_path: string }) =>
  `${file.bucket}/${file.storage_path}`;

export async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return envelopeError("unauthorized", "Missing Authorization header", 401);

  const caller = createAuthClient(authHeader);
  const attempted = new Set<string>();
  const failedBuckets = new Set<string>();
  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    const { data: leftovers, error } = await caller.rpc("get_leftover_uploads");
    if (error) {
      if (isNotAuthorized(error)) return envelopeError("forbidden", "Not authorized.", 403);
      trackError("get_leftover_uploads RPC failed", { error: error.message, code: error.code });
      return envelopeError("unexpected", "An unexpected error occurred.", 500);
    }

    const untried = leftovers.filter((file) => !attempted.has(keyOf(file)));
    if (untried.length === 0) break;
    for (const [bucket, files] of Map.groupBy(untried, (file) => file.bucket)) {
      for (const file of files) attempted.add(keyOf(file));
      const { error: removeError } = await caller.storage
        .from(bucket)
        .remove(files.map((file) => file.storage_path));
      if (!removeError) continue;
      failedBuckets.add(bucket);
      trackError("leftover files were not removed", { bucket, error: removeError.message });
    }
  }
  return envelopeOk({ failed_buckets: [...failedBuckets] });
}

if (!Deno.env.get("STORAGE_REMOVE_LEFTOVERS_TEST")) {
  Deno.serve(handler);
}
