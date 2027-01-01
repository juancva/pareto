import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { visitorClient } from "./suite-clients";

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
  email = `${label}-${randomUUID()}@example.test`,
): Promise<TestPerson> {
  const created = await service.auth.admin.createUser({
    email,
    password_hash: LOW_COST_HASH_OF_PASSWORD,
    email_confirm: true,
  });
  if (created.error) throw new Error(`createUser failed: ${created.error.message}`);
  await giveName(service, created.data.user.id);
  const client = visitorClient();
  const signedIn = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (signedIn.error) throw new Error(`sign-in failed: ${signedIn.error.message}`);
  return { id: created.data.user.id, email, client };
}

export async function setProfile(
  service: SupabaseClient,
  id: string,
  values: Record<string, unknown>,
): Promise<void> {
  const { error } = await service.from("profiles").update(values).eq("id", id);
  if (error) throw new Error(`profile fixture failed: ${error.message}`);
}

export const giveName = (service: SupabaseClient, id: string) =>
  setProfile(service, id, { first_name: "Test", last_name: "Person" });
