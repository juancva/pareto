import { AppError, type AppErrorCode } from "@repo/db/errors";

export interface ActionSuccess<T> {
  data: T;
  error: null;
}

export interface ActionError {
  data: null;
  error: { code: AppErrorCode; reference?: string };
}

export type ActionResult<T = null> = ActionSuccess<T> | ActionError;

export function actionFail(code: AppErrorCode, reference?: string): ActionError {
  return { data: null, error: reference ? { code, reference } : { code } };
}

export function actionOk<T>(data: T): ActionSuccess<T> {
  return { data, error: null };
}

export function unwrapAction<T>(result: ActionResult<T>): T {
  if (result.error) {
    throw new AppError(result.error.code, { reference: result.error.reference });
  }
  return result.data;
}
