import { revalidatePath } from "next/cache";

import {
  requireAuthAction,
  requireActiveUserAction,
  requireAdminAction,
  type AuthContext,
  type ActiveUserContext,
} from "@/lib/auth/action-guards";
import { failAction } from "@/lib/errors/fail-action";
import { actionOk, type ActionError, type ActionResult } from "@/lib/actions/types";

type GuardLevel = "auth" | "active" | "admin";

type GuardContext<L extends GuardLevel> = L extends "admin" | "active"
  ? ActiveUserContext
  : AuthContext;

interface WithActionOptions<L extends GuardLevel> {
  guard?: L;
  revalidate?: string | string[];
}

async function checkGuard(level: GuardLevel, name: string) {
  switch (level) {
    case "admin":
      return requireAdminAction(name);
    case "active":
      return requireActiveUserAction();
    case "auth":
      return requireAuthAction();
  }
}

function isActionError(result: unknown): result is ActionError {
  return (
    typeof result === "object" && result !== null && "error" in result && Boolean(result.error)
  );
}

export async function withAction<T, L extends GuardLevel = "auth">(
  name: string,
  options: WithActionOptions<L>,
  fn: (ctx: GuardContext<L>) => Promise<T | ActionError>,
): Promise<ActionResult<T>> {
  try {
    const ctx = await checkGuard(options.guard ?? "auth", name);
    if ("error" in ctx) return ctx;

    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- checkGuard(level) returns the context of L, which TypeScript cannot follow through a conditional type
    const result = await fn(ctx as GuardContext<L>);
    if (isActionError(result)) return result;

    for (const path of [options.revalidate ?? []].flat()) revalidatePath(path);
    return actionOk(result);
  } catch (err) {
    return failAction(`action.${name}`, err);
  }
}
