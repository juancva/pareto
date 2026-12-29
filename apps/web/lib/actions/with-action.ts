import type { ActiveUserContext } from "@/lib/auth/action-guards";
import { failAction } from "@/lib/errors/fail-action";
import { actionOk, type ActionError, type ActionResult } from "@/lib/actions/types";

function isActionError(result: unknown): result is ActionError {
  return (
    typeof result === "object" && result !== null && "error" in result && Boolean(result.error)
  );
}

export async function withAction<T>(
  name: string,
  guard: (attemptedAction: string) => Promise<ActiveUserContext | ActionError>,
  fn: (context: ActiveUserContext) => Promise<T | ActionError>,
): Promise<ActionResult<T>> {
  try {
    const context = await guard(name);
    if (isActionError(context)) return context;

    const result = await fn(context);
    return isActionError(result) ? result : actionOk(result);
  } catch (err) {
    return failAction(`action.${name}`, err);
  }
}
