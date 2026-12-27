import { createClient } from "@repo/db";
import { AppError, toAppError } from "@repo/db/errors";

export async function redeemSignUpCode(email: string, code: string): Promise<string> {
  const supabase = createClient();
  const { data: answer, error } = await supabase
    .rpc("redeem_sign_up_code", { p_email: email, p_code: code })
    .single();
  if (error) throw error;
  if (answer.status === "code_used_up") throw new AppError("code_used_up");
  if (answer.status !== "ok") throw new AppError("wrong_code");

  const proof = { type: "signup", token_hash: answer.token_hash } as const;
  const { data, error: refusal } = await supabase.auth.verifyOtp(proof);
  if (refusal && toAppError(refusal).code === "link_expired") {
    throw new AppError("wrong_code", { cause: refusal });
  }
  if (refusal || !data.user) throw refusal ?? new Error("The code was accepted without a user");
  return data.user.id;
}
