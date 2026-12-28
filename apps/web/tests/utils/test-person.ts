import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { suiteAddress } from "./suite-address";

const PASSWORD = "Password123!";
const LOW_COST_HASH_OF_PASSWORD = "$2a$06$RFNzE5ZFRuVXXIvUrNrhlu3/np9ypX/QD0GNjgNiMN/E1stnzRfda";

export interface TestPerson {
  id: string;
  email: string;
  client: SupabaseClient;
}

export async function createSignedInPerson(
  service: SupabaseClient,
  label: string,
  userMetadata: Record<string, string> = {},
): Promise<TestPerson> {
  const email = `${label}-${randomUUID()}@example.test`;
  const created = await service.auth.admin.createUser({
    email,
    password_hash: LOW_COST_HASH_OF_PASSWORD,
    email_confirm: true,
    user_metadata: userMetadata,
  });
  if (created.error) throw new Error(`createUser failed: ${created.error.message}`);
  const client = createClient(
    suiteAddress("SUPABASE_URL"),
    process.env.SUPABASE_PUBLISHABLE_KEY || "unset",
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const signedIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signedIn.error) throw new Error(`sign-in failed: ${signedIn.error.message}`);
  return { id: created.data.user.id, email, client };
}
