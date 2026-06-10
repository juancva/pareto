/**
 * Fire-and-forget integration logging for client-side storage operations.
 *
 * Storage uploads bypass every server layer (browser/RN -> Supabase Storage
 * directly), so the always-on logIntegration() wrapper in apps/web/lib/logging
 * (server-only, service client) can never observe them. This helper calls the
 * log_storage_integration RPC instead: SECURITY DEFINER, authenticated-only,
 * operation allowlisted server-side -- see the RPC migration header for the
 * security rationale of this narrow client-side write path.
 *
 * Shared by avatar.ts (web) and avatar.native.ts (RN) per the ADR-0080
 * two-adapters rule: one logging seam, no per-platform drift.
 *
 * Outhouse principle: logging must never crash or slow the upload flow.
 * The RPC call is fire-and-forget and every failure path is swallowed.
 */

import type { ParetoClient } from "@repo/db/types";

/** Mirror of the SQL allowlist in log_storage_integration (single extension point). */
export type StorageOperation = "avatar_upload";

export interface StorageOperationOutcome {
  success: boolean;
  /** HTTP status from the storage response/error, when one exists. */
  statusCode?: number | null;
  durationMs: number;
}

export function logStorageOperation(
  client: ParetoClient,
  operation: StorageOperation,
  outcome: StorageOperationOutcome,
): void {
  try {
    void client
      .rpc("log_storage_integration", {
        p_operation: operation,
        p_success: outcome.success,
        p_status_code: outcome.statusCode ?? undefined,
        p_duration_ms: Math.round(outcome.durationMs),
      })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    // Never let telemetry break an upload.
  }
}

/**
 * Best-effort HTTP status extraction from storage errors. supabase-js storage
 * errors carry `statusCode` (sometimes a numeric string); the RN adapter
 * attaches a numeric `status` to its thrown errors. Anything else (network,
 * timeout) has no status -> null.
 */
export function extractStatusCode(err: unknown): number | null {
  if (typeof err !== "object" || err === null) return null;
  const { status, statusCode } = err as { status?: unknown; statusCode?: unknown };
  for (const candidate of [status, statusCode]) {
    if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
    if (typeof candidate === "string" && /^\d+$/.test(candidate)) return Number(candidate);
  }
  return null;
}
