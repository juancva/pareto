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
  guard?: L;
  revalidate?: string | string[];
}

export async function withAction<T, L extends GuardLevel = "auth">(
  name: string,
  options: WithActionOptions<L>,
  fn: (ctx: GuardContext<L>) => Promise<T | ActionError>,
): Promise<ActionResult<T>> {
  try {
    const guardLevel = (options.guard ?? "auth") as GuardLevel;

    const ctx =
      guardLevel === "admin"
        ? await requireAdminAction(name)
        : guardLevel === "active"
          ? await requireActiveUserAction()
          : await requireAuthAction();

    if ("error" in ctx) return ctx;

    const result = await fn(ctx as GuardContext<L>);

    if (result !== null && typeof result === "object" && "error" in result && result.error) {
      return result as ActionError;
    }

    if (options.revalidate) {
      const paths = Array.isArray(options.revalidate) ? options.revalidate : [options.revalidate];
      for (const path of paths) revalidatePath(path);
    }

    return actionOk(result as T);
  } catch (err) {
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

    if (codeStr === "40001") {
      return actionFail(
        "conflict",
        "Another user modified this record while you were editing. Reload to see the latest version.",
      );
    }

    return actionFail("unexpected", "An unexpected error occurred. Please try again.");
  }
}
