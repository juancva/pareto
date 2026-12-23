import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { suiteAddress } from "../../utils/suite-address";

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

let service: SupabaseClient;
let userId: string;
const email = `old-${randomUUID()}@example.com`;
const newEmail = `new-${randomUUID()}@example.com`;

beforeAll(async () => {
  service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const { data, error } = await service.auth.admin.createUser({
    email,
    password: "Ab12345678.",
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  userId = data.user.id;
});

afterAll(() => deleteTestUser(service, userId));

it("keeps the old email when only the link sent to the new one is used", async () => {
  const { data, error } = await service.auth.admin.generateLink({
    type: "email_change_new",
    email,
    newEmail,
  });
  expect(error).toBeNull();
  const confirmed = await newClient(process.env.SUPABASE_PUBLISHABLE_KEY).auth.verifyOtp({
    type: "email_change",
    email: newEmail,
    token: data.properties!.email_otp,
  });
  expect(confirmed.error).toBeNull();
  const { data: after } = await service.auth.admin.getUserById(userId);
  expect(after.user?.email).toBe(email);
});
