import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const EARLIER_PASSWORD = "Password123!";
const OWNER_PASSWORD = "Cd12345678.";
const NEXT_PASSWORD = "Ef12345678.";

const newClient = (key: string | undefined) =>
  createClient(suiteAddress("SUPABASE_URL"), key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const visitor = () => newClient(process.env.SUPABASE_PUBLISHABLE_KEY);

describe.skipIf(!RUN)(
  "the password of an account is set by who proves the email (integration)",
  () => {
    const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
    let email: string;
    let userId: string | undefined;

    beforeEach(() => {
      email = `first-password-${randomUUID()}@example.test`;
      userId = undefined;
    });

    afterEach(async () => {
      await deleteTestUser(service, userId);
    });

    async function signUpAwaitingProof() {
      const { data, error } = await service.auth.admin.generateLink({
        type: "signup",
        email,
        password: EARLIER_PASSWORD,
      });
      if (error) throw new Error(`sign-up fixture failed: ${error.message}`);
      userId = data.user.id;
      return data.properties;
    }

    async function newLink(type: "invite" | "magiclink" | "recovery") {
      const { data, error } = await service.auth.admin.generateLink({ type, email });
      if (error) throw new Error(`${type} link failed: ${error.message}`);
      return data.properties.hashed_token;
    }

    async function createByAdmin(isConfirmed: boolean) {
      const { data, error } = await service.auth.admin.createUser({
        email,
        password: EARLIER_PASSWORD,
        email_confirm: isConfirmed,
      });
      if (error) throw new Error(`createUser failed: ${error.message}`);
      userId = data.user.id;
    }

    const signInCode = async (password: string) =>
      (await visitor().auth.signInWithPassword({ email, password })).error?.code;

    async function passwordChanges() {
      const { data, error } = await service
        .from("audit_logs")
        .select("action")
        .eq("user_id", userId)
        .eq("action", "password_changed");
      expect(error).toBeNull();
      return data?.length;
    }

    it("replaces the earlier password with the one of the proved session, and records only later changes", async () => {
      const { email_otp } = await signUpAwaitingProof();
      const owner = visitor();
      const proved = await owner.auth.verifyOtp({ type: "signup", email, token: email_otp });
      expect(proved.error).toBeNull();
      expect(await signInCode(EARLIER_PASSWORD)).toBe("invalid_credentials");

      expect((await owner.auth.updateUser({ password: OWNER_PASSWORD })).error).toBeNull();
      expect(await signInCode(OWNER_PASSWORD)).toBeUndefined();
      expect(await signInCode(EARLIER_PASSWORD)).toBe("invalid_credentials");
      expect(await passwordChanges()).toBe(0);

      const savedTwice = await owner.auth.updateUser({ password: OWNER_PASSWORD });
      expect(["current_password_required", "same_password"]).toContain(savedTwice.error?.code);
      expect(await signInCode(OWNER_PASSWORD)).toBeUndefined();

      const changed = await owner.auth.updateUser({
        password: NEXT_PASSWORD,
        current_password: OWNER_PASSWORD,
      });
      expect(changed.error).toBeNull();
      expect(await passwordChanges()).toBe(1);
    });

    it("records a first password that is set long after the email was proved", async () => {
      const { email_otp } = await signUpAwaitingProof();
      const owner = visitor();
      const proved = await owner.auth.verifyOtp({ type: "signup", email, token: email_otp });
      expect(proved.error).toBeNull();
      runSqlLocally(
        `update auth.users set email_confirmed_at = now() - interval '1 day' where id = '${userId}'`,
      );

      expect((await owner.auth.updateUser({ password: OWNER_PASSWORD })).error).toBeNull();
      expect(await passwordChanges()).toBe(1);
    });

    it.each(["signup", "invite", "magiclink", "recovery"] as const)(
      "leaves no earlier password after a %s link",
      async (type) => {
        const { hashed_token } = await signUpAwaitingProof();
        const token_hash = type === "signup" ? hashed_token : await newLink(type);
        expect((await visitor().auth.verifyOtp({ type, token_hash })).error).toBeNull();
        expect(await signInCode(EARLIER_PASSWORD)).toBe("invalid_credentials");
        expect(await passwordChanges()).toBe(0);
      },
    );

    it("leaves no earlier password when an admin confirms the email, and keeps the one the admin sets", async () => {
      await signUpAwaitingProof();
      const confirmed = await service.auth.admin.updateUserById(userId!, { email_confirm: true });
      expect(confirmed.error).toBeNull();
      expect(await signInCode(EARLIER_PASSWORD)).toBe("invalid_credentials");

      await deleteTestUser(service, userId);
      await signUpAwaitingProof();
      const withPassword = await service.auth.admin.updateUserById(userId!, {
        email_confirm: true,
        password: OWNER_PASSWORD,
      });
      expect(withPassword.error).toBeNull();
      expect(await signInCode(OWNER_PASSWORD)).toBeUndefined();
      expect(await passwordChanges()).toBe(0);
    });

    it("keeps the password of an account that never waited for an email", async () => {
      await createByAdmin(true);
      expect(await signInCode(EARLIER_PASSWORD)).toBeUndefined();
      await deleteTestUser(service, userId);

      await createByAdmin(false);
      const confirmed = await service.auth.admin.updateUserById(userId!, { email_confirm: true });
      expect(confirmed.error).toBeNull();
      expect(await signInCode(EARLIER_PASSWORD)).toBeUndefined();
    });

    it("keeps the password of a sign-up that asks for no confirmation", async () => {
      const { data, error } = await visitor().auth.signUp({ email, password: EARLIER_PASSWORD });
      expect(error).toBeNull();
      userId = data.user?.id;
      expect(await signInCode(EARLIER_PASSWORD)).toBeUndefined();
    });
  },
);
