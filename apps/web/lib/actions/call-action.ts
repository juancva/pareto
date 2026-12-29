import { unwrapAction, type ActionResult } from "@/lib/actions/types";
import { failureOf } from "@/lib/errors/report-failure";

export async function callAction<T>(action: () => Promise<ActionResult<T>>): Promise<T> {
  try {
    return unwrapAction(await action());
  } catch (error) {
    throw failureOf(error);
  }
}
