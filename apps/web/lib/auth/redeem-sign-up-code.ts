import { z } from "zod/v4";
import { createClient } from "@repo/db";
import { callFunction } from "@repo/db/call-function";
import { AppError, toAppError } from "@repo/db/errors";
import { parseReply } from "@repo/db/parse-reply";

const answerSchema = z.object({
  data: z.discriminatedUnion("status", [
    z.object({ status: z.literal("ok"), token_hash: z.string() }),
    z.object({ status: z.enum(["wrong_code", "code_used_up"]) }),
  ]),
});

export async function redeemSignUpCode(email: string, code: string): Promise<string> {
  const reply = await callFunction("redeem-sign-up-code", { email, code });
  const { data: answer } = parseReply(answerSchema, reply, "redeem-sign-up-code");
  if (answer.status !== "ok") throw new AppError(answer.status);

  const proof = { type: "signup", token_hash: answer.token_hash } as const;
  const { data, error: refusal } = await createClient().auth.verifyOtp(proof);
  if (refusal && toAppError(refusal).code === "link_expired") {
    throw new AppError("wrong_code", { cause: refusal });
  }
  if (refusal || !data.user) throw refusal ?? new Error("The code was accepted without a user");
  return data.user.id;
}
