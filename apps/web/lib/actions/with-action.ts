/**
 * withAction wrapper: centralizes auth guard, try/catch, error mapping,
 * logError namespacing, and revalidatePath for server actions.
 *
 * Each server action becomes a thin definition that returns withAction(...).
 *
 * Standards:
 *  - .claude/skills/project-standards/reference/backend-layers.md
 *  - .claude/skills/project-standards/reference/observability-logging.md
 *  - .claude/skills/project-standards/reference/observability-logging.md
 *
 * Errors are mapped:
 *  - Postgres 42501 (insufficient_privilege) -> forbidden
 *  - PGRST301 (RLS denied) -> forbidden
 *  - Postgres 40001 (any application-raised optimistic-concurrency signal) -> conflict
 *  - Anything else -> unexpected (logged with full message)
 *
 * If the inner fn returns an ActionError directly (e.g. business rule), it is
 * passed through unchanged (not re-wrapped).
 */

import { revalidatePath } from "next/cache";

import {
  requireAuthAction,
  requireActiveUserAction,
  requireAdminAction,
  type AuthContext,
  type ActiveUserContext,
} from "@/lib/auth/action-guards";
import { logError } from "@/lib/logging";
import { actionFail, actionOk, type ActionError, type ActionResult } from "@/lib/actions/types";

type GuardLevel = "auth" | "active" | "admin";

type GuardContext<L extends GuardLevel> = L extends "admin" | "active"
  ? ActiveUserContext
  : AuthContext;

interface WithActionOptions<L extends GuardLevel> {
  /** Default: "auth" (JWT-only). Use "active" for is_active check, "admin" for role gate. */
  guard?: L;
  /** Path or paths to revalidate on success. */
  revalidate?: string | string[];
}

/**
 * Wrap a server action body with auth + error handling.
 *
 * @example
 * export async function updateNotificationFlagAction(input: { key: string; value: boolean }) {
 *   const parsed = schema.safeParse(input);
 *   if (!parsed.success) return actionFail("invalid_input", parsed.error.message);
 *
 *   return withAction(
 *     "notification-flags.update",
 *     { guard: "admin", revalidate: "/admin/settings" },
 *     async ({ supabase }) => {
 *       const { error } = await supabase.rpc("update_notification_flag", { ... });
 *       if (error) throw error;
 *       return null;
 *     },
 *   );
 * }
 */
export async function withAction<T, L extends GuardLevel = "auth">(
  name: string,
  options: WithActionOptions<L>,
  fn: (ctx: GuardContext<L>) => Promise<T | ActionError>,
): Promise<ActionResult<T>> {
  try {
    const guardLevel = (options.guard ?? "auth") as GuardLevel;

    const ctx =
      guardLevel === "admin"
        ? await requireAdminAction()
        : guardLevel === "active"
          ? await requireActiveUserAction()
          : await requireAuthAction();

    if ("error" in ctx) return ctx;

    const result = await fn(ctx as GuardContext<L>);

    // Allow body to short-circuit with ActionError (business rule errors).
    if (result !== null && typeof result === "object" && "error" in result && result.error) {
      return result as ActionError;
    }

    if (options.revalidate) {
      const paths = Array.isArray(options.revalidate) ? options.revalidate : [options.revalidate];
      for (const path of paths) revalidatePath(path);
    }

    return actionOk(result as T);
  } catch (err) {
    // Postgres/Supabase errors are plain objects with .message (not Error instances).
    const errMessage = (err as { message?: unknown } | null)?.message;
    const message =
      err instanceof Error
        ? err.message
        : typeof errMessage === "string"
          ? errMessage
          : String(err);
    const code = (err as { code?: unknown })?.code;
    const codeStr = typeof code === "string" ? code : undefined;

    void logError(`action.${name}`, message, codeStr ? { code: codeStr } : undefined);

    if (codeStr === "42501" || codeStr === "PGRST301") {
      return actionFail("forbidden", "You do not have permission for this action.");
    }

    // 40001 (serialization_failure) is the SQLSTATE used by all
    // optimistic-concurrency RPCs in this project (upsert_legal_page,
    // confirm_user_file, etc.). Supabase-js uses HTTP and does NOT retry
    // 40001 before surfacing it to the caller — any 40001 that reaches
    // withAction is an application-raised conflict signal, not a real
    // Postgres transaction serialization failure (those are retried at the
    // driver/pgbouncer level and never reach the SDK).
    if (codeStr === "40001") {
      return actionFail(
        "conflict",
        "Another user modified this record while you were editing. Reload to see the latest version.",
      );
    }

    return actionFail("unexpected", "An unexpected error occurred. Please try again.");
  }
}
