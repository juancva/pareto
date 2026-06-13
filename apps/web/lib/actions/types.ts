/**
 * Canonical error codes for ActionResult. Add new codes here so consumers
 * can switch on them type-safely. Standard: .claude/skills/project-standards/reference/observability-logging.md
 */
export type ActionErrorCode =
  | "auth_required"
  | "deactivated"
  | "forbidden"
  | "invalid_input"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "unexpected";

export interface ActionSuccess<T> {
  data: T;
  error: null;
}

export interface ActionError {
  data: null;
  error: { code: ActionErrorCode | (string & {}); message: string };
}

export type ActionResult<T = null> = ActionSuccess<T> | ActionError;

export function actionFail(code: ActionErrorCode | (string & {}), message: string): ActionError {
  return { data: null, error: { code, message } };
}

export function actionOk<T>(data: T): ActionSuccess<T> {
  return { data, error: null };
}
