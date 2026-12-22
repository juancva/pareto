import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";
import { reportAuthEvent } from "@/lib/auth/report-auth-event";

export async function confirmCurrentPassword(
  { email, password }: { email: string; password: string },
  failedEvent: "email_reauth_failed" | "password_reauth_failed",
): Promise<void> {
  const { error } = await createClient().auth.signInWithPassword({ email, password });
  if (!error) return;

  void reportAuthEvent(failedEvent);
  if (error.code === "invalid_credentials") {
    throw new AppError("wrong_current_password", { cause: error });
  }
  if (error.code === "user_banned") throw new AppError("deactivated", { cause: error });
  throw toAppError(error);
}
