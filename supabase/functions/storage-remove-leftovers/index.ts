import { type DatabaseCall, databaseEndpoint } from "../_shared/database-endpoint.ts";
import { envelopeOk, envelopeUnexpected } from "../_shared/envelope.ts";

const MAX_BATCHES = 10;

async function removeLeftovers({ admin, trackError }: DatabaseCall): Promise<Response> {
  const failedBuckets = new Set<string>();
  let last: { bucket: string; storage_path: string } | undefined;
  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    const { data: leftovers, error } = await admin.rpc("get_leftover_uploads", {
      p_after_bucket: last?.bucket,
      p_after_path: last?.storage_path,
    });
    if (error) {
      trackError("get_leftover_uploads RPC failed", { error: error.message, code: error.code });
      return envelopeUnexpected();
    }

    last = leftovers.at(-1);
    if (!last) break;
    for (const [bucket, files] of Map.groupBy(leftovers, (file) => file.bucket)) {
      const { error: removeError } = await admin.storage
        .from(bucket)
        .remove(files.map((file) => file.storage_path));
      if (!removeError) continue;
      failedBuckets.add(bucket);
      trackError("leftover files were not removed", { bucket, error: removeError.message });
    }
  }
  return envelopeOk({ failed_buckets: [...failedBuckets] });
}

export const handler = databaseEndpoint("storage-remove-leftovers", removeLeftovers);

if (!Deno.env.get("STORAGE_REMOVE_LEFTOVERS_TEST")) {
  Deno.serve(handler);
}
