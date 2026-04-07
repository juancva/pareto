/**
 * Unit tests for validatePassword() and PASSWORD_RULES.
 * P0 — password policy enforcement prevents weak credential creation.
 */

import { describe, it, expect } from "vitest";
import { validatePassword, PASSWORD_RULES } from "@/lib/auth/validate-password";

describe("PASSWORD_RULES", () => {
  it("has exactly 4 rules", () => {
    expect(PASSWORD_RULES).toHaveLength(4);
  });

  it("includes the required rule categories", () => {
    const labels = PASSWORD_RULES.map((r) => r.label);
    expect(labels).toContain("At least 8 characters");
    expect(labels).toContain("Uppercase letter");
    expect(labels).toContain("Lowercase letter");
    expect(labels).toContain("Number");
  });

  it("each rule has a label and a regex", () => {
    for (const rule of PASSWORD_RULES) {
      expect(typeof rule.label).toBe("string");
      expect(rule.regex).toBeInstanceOf(RegExp);
    }
  });
});

describe("validatePassword", () => {
  describe("valid passwords", () => {
    it("returns null for a strong password meeting all rules", () => {
      expect(validatePassword("Secure1Pass")).toBeNull();
    });

    it("returns null for a password that is exactly 8 characters with all rule requirements", () => {
      expect(validatePassword("Passw0rd")).toBeNull();
    });

    it("returns null for a long complex password", () => {
      expect(validatePassword("MyLongPassphrase42!")).toBeNull();
    });
  });

  describe("invalid passwords", () => {
    it("returns an error string when password is too short (< 8 chars)", () => {
      const result = validatePassword("Ab1");
      expect(result).toBeTypeOf("string");
      expect(result).not.toBeNull();
    });

    it("returns an error string when password has no uppercase letter", () => {
      const result = validatePassword("nocapital1");
      expect(result).toBeTypeOf("string");
    });

    it("returns an error string when password has no lowercase letter", () => {
      const result = validatePassword("NOLOWER1");
      expect(result).toBeTypeOf("string");
    });

    it("returns an error string when password has no digit", () => {
      const result = validatePassword("NoDigitPass");
      expect(result).toBeTypeOf("string");
    });

    it("returns an error string for an empty string", () => {
      const result = validatePassword("");
      expect(result).toBeTypeOf("string");
    });

    it("returns an error string when all rules fail", () => {
      expect(validatePassword("weak")).toBeTypeOf("string");
    });
  });

  describe("error message content", () => {
    it("mentions the key requirements in the error message", () => {
      const msg = validatePassword("weak");
      expect(msg).toContain("8 characters");
      expect(msg).toContain("uppercase");
      expect(msg).toContain("lowercase");
      expect(msg).toContain("number");
    });
  });
});
