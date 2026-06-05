/**
 * Unit tests for Zod password schemas in @repo/validators.
 * P0 — schema validation guards auth RPCs; failures here mean bad data reaches the server.
 *
 * Zod v4 is used (import from "zod/v4" in source).
 * passwordSchema enforces: min 8 chars, uppercase, lowercase, digit, max 72 (bcrypt limit).
 * signUpSchema and updatePasswordSchema add cross-field confirmPassword matching.
 * emailSchema is tested via loginSchema and signUpSchema (both include it).
 */

import { describe, it, expect } from "vitest";
import {
  emailSchema,
  passwordSchema,
  loginSchema,
  signUpSchema,
  forgotPasswordSchema,
  updatePasswordSchema,
  changePasswordWithCurrentSchema,
  changeEmailWithCurrentSchema,
} from "../src/index";

const VALID_PASSWORD = "Secure1Pass";
const VALID_EMAIL = "maria.garcia@example.com";

/** First validation message Zod reports for a password input, or undefined if it passes. */
function firstPasswordMessage(input: string): string | undefined {
  const r = passwordSchema.safeParse(input);
  return r.success ? undefined : r.error.issues[0]?.message;
}

// ─── emailSchema ─────────────────────────────────────────────────────────────

describe("emailSchema", () => {
  it("accepts a valid email address", () => {
    expect(emailSchema.safeParse(VALID_EMAIL).success).toBe(true);
  });

  it("accepts email with subdomain", () => {
    expect(emailSchema.safeParse("user@mail.example.co.uk").success).toBe(true);
  });

  it("rejects an empty string", () => {
    const result = emailSchema.safeParse("");
    expect(result.success).toBe(false);
  });

  it("rejects a string without @ sign", () => {
    expect(emailSchema.safeParse("notanemail").success).toBe(false);
  });

  it("rejects a string missing the domain part", () => {
    expect(emailSchema.safeParse("user@").success).toBe(false);
  });

  it("rejects a whitespace-only string", () => {
    expect(emailSchema.safeParse("   ").success).toBe(false);
  });
});

// ─── passwordSchema ──────────────────────────────────────────────────────────

describe("passwordSchema", () => {
  it("accepts a valid strong password", () => {
    expect(passwordSchema.safeParse(VALID_PASSWORD).success).toBe(true);
  });

  it("accepts a password at exactly 8 characters (boundary: min)", () => {
    expect(passwordSchema.safeParse("Abcde1fg").success).toBe(true);
  });

  // S1-S13: bcrypt silently truncates at 72 bytes; cap at 72 to surface the limit
  it("accepts a password at exactly 72 characters (boundary: bcrypt max)", () => {
    const long = "Aa1" + "x".repeat(69);
    expect(passwordSchema.safeParse(long).success).toBe(true);
  });

  it("rejects a password longer than 72 characters (S1-S13: bcrypt truncation boundary)", () => {
    const tooLong = "Aa1" + "x".repeat(70);
    expect(passwordSchema.safeParse(tooLong).success).toBe(false);
  });

  it("rejects an empty string", () => {
    expect(passwordSchema.safeParse("").success).toBe(false);
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(passwordSchema.safeParse("Ab1cDe").success).toBe(false);
  });

  it("rejects a password at 7 characters (boundary: just under min)", () => {
    expect(passwordSchema.safeParse("Secure1").success).toBe(false);
  });

  it("rejects a password missing an uppercase letter", () => {
    expect(passwordSchema.safeParse("secure1pass").success).toBe(false);
  });

  it("rejects a password missing a lowercase letter", () => {
    expect(passwordSchema.safeParse("SECURE1PASS").success).toBe(false);
  });

  it("rejects a password missing a digit", () => {
    expect(passwordSchema.safeParse("SecurePass").success).toBe(false);
  });

  it("rejects a whitespace-only string", () => {
    expect(passwordSchema.safeParse("        ").success).toBe(false);
  });

  it("rejects a password that meets length but not character rules", () => {
    expect(passwordSchema.safeParse("alllowercase").success).toBe(false);
  });

  it("accepts a password with special characters alongside required chars", () => {
    expect(passwordSchema.safeParse("Secure1P@ss!").success).toBe(true);
  });

  // ── Message contract (regression: short passwords showed a misleading "whitespace" error) ──
  // The live requirements checklist owns complexity feedback; the schema deliberately has NO
  // explicit min(8) message. Empty -> "required"; any other failure -> generic "does not meet
  // all requirements" (which the UI renders as a header above the checklist). Never "whitespace".

  it("reports 'Password is required' for an empty string", () => {
    expect(firstPasswordMessage("")).toBe("Password is required");
  });

  it("reports the generic requirements message for a short numeric password", () => {
    expect(firstPasswordMessage("12")).toBe("Password does not meet all requirements");
  });

  it("reports the generic requirements message for a 6-char password that meets character rules", () => {
    expect(firstPasswordMessage("Ab1cDe")).toBe("Password does not meet all requirements");
  });

  it("reports the generic requirements message for an all-whitespace password", () => {
    expect(firstPasswordMessage("        ")).toBe("Password does not meet all requirements");
  });

  it("never surfaces the word 'whitespace' in any password error", () => {
    for (const input of ["12", "Ab1cDe", "        ", ""]) {
      expect(firstPasswordMessage(input) ?? "").not.toContain("whitespace");
    }
  });

  it("never surfaces a standalone length message (checklist owns the 8-char rule)", () => {
    for (const input of ["12", "Ab1cDe"]) {
      expect(firstPasswordMessage(input)).not.toContain("at least 8");
    }
  });
});

// ─── loginSchema ─────────────────────────────────────────────────────────────

describe("loginSchema", () => {
  it("passes with valid email and any non-empty password", () => {
    const result = loginSchema.safeParse({
      email: VALID_EMAIL,
      password: "anypassword",
    });
    expect(result.success).toBe(true);
  });

  it("does NOT enforce password strength rules (login only checks non-empty)", () => {
    // loginSchema uses z.string().min(1) for password — not passwordSchema
    const result = loginSchema.safeParse({
      email: VALID_EMAIL,
      password: "weak",
    });
    expect(result.success).toBe(true);
  });

  it("fails when email is empty", () => {
    const result = loginSchema.safeParse({ email: "", password: "anypassword" });
    expect(result.success).toBe(false);
  });

  it("fails when password is empty", () => {
    const result = loginSchema.safeParse({ email: VALID_EMAIL, password: "" });
    expect(result.success).toBe(false);
  });

  it("fails when email is invalid", () => {
    const result = loginSchema.safeParse({ email: "not-an-email", password: "anypassword" });
    expect(result.success).toBe(false);
  });
});

// ─── signUpSchema ─────────────────────────────────────────────────────────────

describe("signUpSchema", () => {
  it("passes when email, password, and confirmPassword are all valid and match", () => {
    const result = signUpSchema.safeParse({
      email: VALID_EMAIL,
      password: VALID_PASSWORD,
      confirmPassword: VALID_PASSWORD,
    });
    expect(result.success).toBe(true);
  });

  it("fails when passwords do not match", () => {
    const result = signUpSchema.safeParse({
      email: VALID_EMAIL,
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
      email: VALID_EMAIL,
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

  it("fails when confirmPassword is empty", () => {
    const result = signUpSchema.safeParse({
      email: VALID_EMAIL,
      password: VALID_PASSWORD,
      confirmPassword: "",
    });
    expect(result.success).toBe(false);
  });

  it("error path is on confirmPassword (not root) for mismatch", () => {
    const result = signUpSchema.safeParse({
      email: VALID_EMAIL,
      password: VALID_PASSWORD,
      confirmPassword: "Different9X",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("confirmPassword");
      expect(paths).not.toContain("password");
    }
  });
});

// ─── forgotPasswordSchema ────────────────────────────────────────────────────

describe("forgotPasswordSchema", () => {
  it("passes with a valid email", () => {
    expect(forgotPasswordSchema.safeParse({ email: VALID_EMAIL }).success).toBe(true);
  });

  it("fails with an empty email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "" }).success).toBe(false);
  });

  it("fails with an invalid email format", () => {
    expect(forgotPasswordSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });
});

// ─── changePasswordWithCurrentSchema ────────────────────────────────────────

describe("changePasswordWithCurrentSchema", () => {
  it("passes when all fields are valid and passwords match", () => {
    const result = changePasswordWithCurrentSchema.safeParse({
      currentPassword: "OldPass1",
      password: VALID_PASSWORD,
      confirmPassword: VALID_PASSWORD,
    });
    expect(result.success).toBe(true);
  });

  it("fails when currentPassword is empty", () => {
    const result = changePasswordWithCurrentSchema.safeParse({
      currentPassword: "",
      password: VALID_PASSWORD,
      confirmPassword: VALID_PASSWORD,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("currentPassword");
    }
  });

  it("fails when new password does not meet strength rules", () => {
    const result = changePasswordWithCurrentSchema.safeParse({
      currentPassword: "OldPass1",
      password: "weak",
      confirmPassword: "weak",
    });
    expect(result.success).toBe(false);
  });

  it("fails when confirmPassword does not match new password", () => {
    const result = changePasswordWithCurrentSchema.safeParse({
      currentPassword: "OldPass1",
      password: VALID_PASSWORD,
      confirmPassword: "Different9X",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("confirmPassword");
    }
  });

  it("fails when new password equals current password", () => {
    const result = changePasswordWithCurrentSchema.safeParse({
      currentPassword: VALID_PASSWORD,
      password: VALID_PASSWORD,
      confirmPassword: VALID_PASSWORD,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("password");
    }
  });

  it("fails when confirmPassword is empty", () => {
    const result = changePasswordWithCurrentSchema.safeParse({
      currentPassword: "OldPass1",
      password: VALID_PASSWORD,
      confirmPassword: "",
    });
    expect(result.success).toBe(false);
  });
});

// ─── changeEmailWithCurrentSchema ────────────────────────────────────────────

describe("changeEmailWithCurrentSchema", () => {
  it("passes with valid current password and new email", () => {
    const result = changeEmailWithCurrentSchema.safeParse({
      currentPassword: "OldPass1",
      email: "new@example.com",
    });
    expect(result.success).toBe(true);
  });

  it("fails when currentPassword is empty", () => {
    const result = changeEmailWithCurrentSchema.safeParse({
      currentPassword: "",
      email: "new@example.com",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("currentPassword");
    }
  });

  it("fails when email is invalid", () => {
    const result = changeEmailWithCurrentSchema.safeParse({
      currentPassword: "OldPass1",
      email: "not-an-email",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("email");
    }
  });

  it("fails when email is empty", () => {
    const result = changeEmailWithCurrentSchema.safeParse({
      currentPassword: "OldPass1",
      email: "",
    });
    expect(result.success).toBe(false);
  });
});

// ─── updatePasswordSchema ─────────────────────────────────────────────────────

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

  it("fails when password is missing a digit", () => {
    const result = updatePasswordSchema.safeParse({
      password: "SecurePass",
      confirmPassword: "SecurePass",
    });
    expect(result.success).toBe(false);
  });

  it("error path is on confirmPassword for mismatch", () => {
    const result = updatePasswordSchema.safeParse({
      password: VALID_PASSWORD,
      confirmPassword: "WrongPass9",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("confirmPassword");
    }
  });
});
