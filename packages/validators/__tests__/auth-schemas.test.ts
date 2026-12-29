import { describe, expect, it } from "vitest";
import type { ZodType } from "zod/v4";
import {
  changeEmailSchema,
  changePasswordWithCurrentSchema,
  emailOnlySchema,
  emailSchema,
  loginSchema,
  passwordSchema,
  signUpSchema,
  updatePasswordSchema,
} from "../src/index";

const PASSWORD = "Secure1Pass";
const EMAIL = "maria.garcia@example.test";
const PASSWORD_OF_72 = `Aa1${"x".repeat(69)}`;
const TOO_LONG =
  "Password is too long. Use 72 characters or fewer; accents and emojis count as more than one.";
const UNMET = "Password does not meet all requirements";

function refusals(schema: ZodType, input: unknown): string[] {
  const { error } = schema.safeParse(input);
  return (error?.issues ?? []).map(({ path, message }) => [...path, message].join(": "));
}

describe("emailSchema", () => {
  it.each([EMAIL, "user@mail.example.co.uk"])("accepts %s", (email) => {
    expect(refusals(emailSchema, email)).toEqual([]);
  });

  it.each(["notanemail", "user@", "   "])("refuses %j", (email) => {
    expect(refusals(emailSchema, email)).toEqual(["Please enter a valid email"]);
  });

  it("asks for an email, and for one of 254 characters or fewer", () => {
    expect(refusals(emailSchema, "")[0]).toBe("Email is required");
    expect(refusals(emailSchema, `${"a".repeat(243)}@example.test`)).toContain(
      "Email must be 254 characters or fewer",
    );
  });
});

describe("passwordSchema", () => {
  it.each([PASSWORD, "Abcde1fg", "Secure1P@ss!", PASSWORD_OF_72])("accepts %s", (password) => {
    expect(refusals(passwordSchema, password)).toEqual([]);
  });

  it.each([
    ["no text", "", "Password is required"],
    ["7 characters", "Secure1", UNMET],
    ["no uppercase letter", "secure1pass", UNMET],
    ["no lowercase letter", "SECURE1PASS", UNMET],
    ["no number", "SecurePass", UNMET],
    ["only spaces", "        ", UNMET],
    ["73 characters, which bcrypt would cut", `${PASSWORD_OF_72}x`, TOO_LONG],
    ["39 characters that take 75 bytes", `Aa1${"ñ".repeat(36)}`, TOO_LONG],
  ])("refuses a password with %s", (_what, password, message) => {
    expect(refusals(passwordSchema, password)[0]).toBe(message);
  });
});

describe("the forms", () => {
  const credentials = { email: EMAIL, password: PASSWORD };
  const newPassword = { password: PASSWORD, confirmPassword: PASSWORD };
  const signUp = { ...credentials, confirmPassword: PASSWORD };
  const changePassword = { ...newPassword, currentPassword: "OldPass1" };
  const changeEmail = { email: EMAIL, currentPassword: "OldPass1" };

  it.each([
    ["login", loginSchema, credentials],
    ["login with an old weak password", loginSchema, { ...credentials, password: "weak" }],
    [
      "login with a long password, which the server refuses",
      loginSchema,
      { ...credentials, password: `${PASSWORD_OF_72}x` },
    ],
    ["sign-up", signUpSchema, signUp],
    ["email on its own", emailOnlySchema, { email: EMAIL }],
    ["new password", updatePasswordSchema, newPassword],
    ["password change", changePasswordWithCurrentSchema, changePassword],
    ["email change", changeEmailSchema("old@example.test"), changeEmail],
  ])("accept a valid %s", (_form, schema, input) => {
    expect(refusals(schema, input)).toEqual([]);
  });

  it.each([
    ["login", loginSchema, credentials],
    ["sign-up", signUpSchema, signUp],
    ["email on its own", emailOnlySchema, { email: EMAIL }],
    ["email change", changeEmailSchema("old@example.test"), changeEmail],
  ])("refuse an invalid email at the %s", (_form, schema, input) => {
    expect(refusals(schema, { ...input, email: "not-an-email" })).toEqual([
      "email: Please enter a valid email",
    ]);
  });

  it.each([
    ["sign-up", signUpSchema, signUp],
    ["new password", updatePasswordSchema, newPassword],
    ["password change", changePasswordWithCurrentSchema, changePassword],
  ])("ask for a strong password, written twice, at the %s", (_form, schema, input) => {
    expect(refusals(schema, { ...input, password: "weak", confirmPassword: "weak" })).toEqual([
      `password: ${UNMET}`,
    ]);
    expect(refusals(schema, { ...input, confirmPassword: "Different9X" })).toEqual([
      "confirmPassword: Passwords do not match",
    ]);
    expect(refusals(schema, { ...input, confirmPassword: "" })).toContain(
      "confirmPassword: Please confirm your password",
    );
  });

  it.each([
    [loginSchema, credentials, "password", "Password is required"],
    [
      changePasswordWithCurrentSchema,
      changePassword,
      "currentPassword",
      "Current password is required",
    ],
    [
      changeEmailSchema("old@example.test"),
      changeEmail,
      "currentPassword",
      "Current password is required",
    ],
  ])("ask for the password: %#", (schema, input, field, message) => {
    expect(refusals(schema, { ...input, [field]: "" })).toEqual([`${field}: ${message}`]);
  });

  it("refuse the current email as the new one, whatever its capital letters", () => {
    expect(refusals(changeEmailSchema("Maria.Garcia@example.test"), changeEmail)).toEqual([
      "email: New email must be different from your current address",
    ]);
  });

  it("refuse the current password as the new one", () => {
    expect(
      refusals(changePasswordWithCurrentSchema, { ...changePassword, currentPassword: PASSWORD }),
    ).toEqual(["password: New password must be different from current password"]);
  });
});
