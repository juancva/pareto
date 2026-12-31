import { type DatabaseCall, databaseEndpoint } from "../_shared/database-endpoint.ts";
import { envelopeOk, envelopeUnexpected } from "../_shared/envelope.ts";

const MAX_BATCHES = 10;

const keyOf = (file: { bucket: string; storage_path: string }) =>
  `${file.bucket}/${file.storage_path}`;

async function removeLeftovers({ admin, trackError }: DatabaseCall): Promise<Response> {
  const attempted = new Set<string>();
  const failedBuckets = new Set<string>();
  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    const { data: leftovers, error } = await admin.rpc("get_leftover_uploads");
    if (error) {
      trackError("get_leftover_uploads RPC failed", { error: error.message, code: error.code });
      return envelopeUnexpected();
    }

    const untried = leftovers.filter((file) => !attempted.has(keyOf(file)));
    if (untried.length === 0) break;
    for (const [bucket, files] of Map.groupBy(untried, (file) => file.bucket)) {
      for (const file of files) attempted.add(keyOf(file));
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
