import type { ParetoClient } from "@repo/db/types";

export type StorageOperation = "avatar_upload";

export interface StorageOperationOutcome {
  success: boolean;
  statusCode?: number | null;
  durationMs: number;
}

export type ReportLogFailure = (error: unknown) => void;

export async function logStorageOperation(
  client: ParetoClient,
  operation: StorageOperation,
  outcome: StorageOperationOutcome,
  reportLogFailure: ReportLogFailure,
): Promise<void> {
  try {
    const { error } = await client.rpc("log_storage_integration", {
      p_operation: operation,
      p_success: outcome.success,
      p_status_code: outcome.statusCode ?? undefined,
      p_duration_ms: Math.round(outcome.durationMs),
    });
    if (error) reportLogFailure(error);
  } catch (error) {
    reportLogFailure(error);
  }
}

export function extractStatusCode(err: unknown): number | null {
  if (typeof err !== "object" || err === null) return null;
  const { status, statusCode } = err as { status?: unknown; statusCode?: unknown };
  for (const candidate of [status, statusCode]) {
    if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
    if (typeof candidate === "string" && /^\d+$/.test(candidate)) return Number(candidate);
  }
  return null;
}
