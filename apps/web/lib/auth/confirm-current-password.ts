import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";

export async function confirmCurrentPassword(
  credentials: { email: string; password: string },
  captchaToken?: string,
): Promise<void> {
  const { error } = await createClient().auth.signInWithPassword({
    ...credentials,
    options: { captchaToken },
  });
  if (!error) return;
  if (error.code === "user_banned") throw new AppError("deactivated", { cause: error });

  const failure = toAppError(error);
  if (failure.code !== "invalid_credentials") throw failure;
  throw new AppError("wrong_current_password", { cause: error });
}
