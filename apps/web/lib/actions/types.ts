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

export const ALERTED_BY_THE_SERVER: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "unexpected",
  "unavailable",
  "email_credentials_pending",
]);

export function actionFail(code: AppErrorCode, reference?: string): ActionError {
  return { data: null, error: reference ? { code, reference } : { code } };
}

export function actionOk<T>(data: T): ActionSuccess<T> {
  return { data, error: null };
}

export function unwrapAction<T>(result: ActionResult<T>): T {
  if (result.error) {
    const { code, reference } = result.error;
    throw Object.assign(new AppError(code, { reference }), { failedOnServer: true });
  }
  return result.data;
}
