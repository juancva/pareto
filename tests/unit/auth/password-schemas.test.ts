/**
 * Unit tests for Zod password schemas.
 * P0 — schema validation is the first line of defence before auth RPCs are called.
 *
 * Zod v4 is used in this project (import from "zod/v4").
 * signUpPasswordSchema and updatePasswordSchema both include a cross-field
 * confirmPassword refine that must reject mismatches regardless of field strength.
 */

import { describe, it, expect } from "vitest";
import { passwordSchema, signUpSchema, updatePasswordSchema } from "@/lib/auth/password-schemas";

const VALID_PASSWORD = "Secure1Pass";

describe("passwordSchema", () => {
  it("accepts a strong password", () => {
    const result = passwordSchema.safeParse(VALID_PASSWORD);
    expect(result.success).toBe(true);
  });

  it("rejects an empty password", () => {
    const result = passwordSchema.safeParse("");
    expect(result.success).toBe(false);
  });

  it("rejects a password that is too short", () => {
    const result = passwordSchema.safeParse("Ab1");
    expect(result.success).toBe(false);
  });

  it("rejects a password with no uppercase letter", () => {
    const result = passwordSchema.safeParse("nocapital1");
    expect(result.success).toBe(false);
  });

  it("rejects a password with no lowercase letter", () => {
    const result = passwordSchema.safeParse("NOLOWER1");
    expect(result.success).toBe(false);
  });

  it("rejects a password with no digit", () => {
    const result = passwordSchema.safeParse("NoDigitPass");
    expect(result.success).toBe(false);
  });
});

describe("signUpSchema", () => {
  it("passes when email, password, and confirmPassword are all valid and match", () => {
    const result = signUpSchema.safeParse({
      email: "maria.lopez@example.com",
      password: VALID_PASSWORD,
      confirmPassword: VALID_PASSWORD,
    });
    expect(result.success).toBe(true);
  });

  it("fails when passwords do not match", () => {
    const result = signUpSchema.safeParse({
      email: "maria.lopez@example.com",
      password: VALID_PASSWORD,
      confirmPassword: "WrongPass9",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("confirmPassword");
    }
  });

  it("fails when password is weak even if confirmPassword matches", () => {
    const result = signUpSchema.safeParse({
      email: "maria.lopez@example.com",
      password: "weak",
      confirmPassword: "weak",
    });
    expect(result.success).toBe(false);
  });

  it("fails when email is missing", () => {
    const result = signUpSchema.safeParse({
      email: "",
      password: VALID_PASSWORD,
      confirmPassword: VALID_PASSWORD,
    });
    expect(result.success).toBe(false);
  });

  it("fails when email is invalid", () => {
    const result = signUpSchema.safeParse({
      email: "not-an-email",
      password: VALID_PASSWORD,
      confirmPassword: VALID_PASSWORD,
    });
    expect(result.success).toBe(false);
  });
});

describe("updatePasswordSchema", () => {
  it("passes when password and confirmPassword are valid and match", () => {
    const result = updatePasswordSchema.safeParse({
      password: VALID_PASSWORD,
      confirmPassword: VALID_PASSWORD,
    });
    expect(result.success).toBe(true);
  });

  it("fails when passwords do not match", () => {
    const result = updatePasswordSchema.safeParse({
      password: VALID_PASSWORD,
      confirmPassword: "DifferentPass9",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("confirmPassword");
    }
  });

  it("fails when password is too short", () => {
    const result = updatePasswordSchema.safeParse({
      password: "Ab1",
      confirmPassword: "Ab1",
    });
    expect(result.success).toBe(false);
  });

  it("fails when confirmPassword is empty", () => {
    const result = updatePasswordSchema.safeParse({
      password: VALID_PASSWORD,
      confirmPassword: "",
    });
    expect(result.success).toBe(false);
  });
});
