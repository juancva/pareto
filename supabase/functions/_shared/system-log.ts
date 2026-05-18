/**
 * Direct INSERT helper into public.system_logs from Edge Functions.
 *
 * Why not the `log_event` RPC?
 *   The `log_event` RPC adds a SECURITY DEFINER role-gate + validators on top
 *   of a plain INSERT. For service-role Edge Functions the role-gate provides
 *   no value (the EF already authenticated as service_role) and the RPC adds
 *   extra failure surface: a stale PostgREST schema cache or RPC signature
 *   drift silently drops EF error logs. This shape is the exact failure class
 *   the `log_error` -> `log_event` typo (db-review Wave 2) silently swallowed.
 *
 * Direct INSERT removes one moving part. The `log_event` RPC stays for in-DB
 * callers (triggers, other RPCs) where the role-gate is the value-add.
 *
 * Ref: post-merge architecture-reviewer S2.
 */
import type { createServiceClient } from "./supabase-client.ts";

type LogLevel = "info" | "warn" | "error" | "debug";

const MAX_MESSAGE_BYTES = 4096;
const MAX_CONTEXT_BYTES = 65_536;
const BYTE_ENCODER = new TextEncoder();

/** Best-effort write to public.system_logs. Never throws. */
export async function logSystemEvent(
  serviceClient: ReturnType<typeof createServiceClient>,
  level: LogLevel,
  source: string,
  message: string,
  context: Record<string, unknown> = {},
): Promise<void> {
  try {
    const trimmedMessage = message.slice(0, MAX_MESSAGE_BYTES);
    // Drop context if oversized rather than fail the insert. The point of
    // this helper is observability never breaks the caller; losing extra
    // context detail is preferable to losing the log line entirely.
    const safeContext =
      BYTE_ENCODER.encode(JSON.stringify(context)).byteLength > MAX_CONTEXT_BYTES
        ? { _truncated: true }
        : context;

    const { error } = await serviceClient.from("system_logs").insert({
      level,
      source,
      message: trimmedMessage,
      context: safeContext,
    });
    if (error) {
      console.error(`[system_logs] ${source}: ${error.message ?? String(error)}`);
    }
  } catch (err) {
    // Last-resort: console only
    console.error(
      `[system_logs fallback] ${source}: ${message}`,
      err instanceof Error ? err.message : String(err),
    );
  }
}
