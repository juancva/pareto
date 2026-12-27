import type { createServiceClient } from "../_shared/supabase-client.ts";

const TOO_MANY_CODES = "SUC01";

export class TooManyCodesError extends Error {}

export async function createSignUpCode(
  admin: ReturnType<typeof createServiceClient>,
  email: string,
  tokenHash: string,
): Promise<string> {
  const { data, error } = await admin.rpc("create_sign_up_code", {
    p_email: email,
    p_token_hash: tokenHash,
  });
  if (error?.code === TOO_MANY_CODES) throw new TooManyCodesError(error.message);
  if (error) throw new Error(`create_sign_up_code failed: ${error.message}`);
  return data;
}
