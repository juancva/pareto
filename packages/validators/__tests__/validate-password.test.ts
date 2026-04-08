/**
 * Unit tests for validatePassword() in @blueprint/validators.
 * P0 — used server-side and client-side before any profile mutation.
 *
 * validatePassword returns null on success, an error string on failure.
 * PASSWORD_RULES exports the 4 requirements array (used for UI checklist rendering).
 */

import { describe, it, expect } from "vitest";
import { validatePassword, PASSWORD_RULES } from "../src/index";

// ─── validatePassword ────────────────────────────────────────────────────────

describe("validatePassword", () => {
  it("returns null for a valid password meeting all rules", () => {
    expect(validatePassword("Secure1Pass")).toBeNull();
  });

  it("returns null for a password with special characters alongside required chars", () => {
    expect(validatePassword("Secure1P@ss!")).toBeNull();
  });

  it("returns null for a password exactly at the minimum 8 characters", () => {
    expect(validatePassword("Abcde1fg")).toBeNull();
  });

  it("returns an error string for an empty password", () => {
    const result = validatePassword("");
    expect(result).toBeTypeOf("string");
    expect(result).not.toBeNull();
  });

  it("returns an error string for a password under 8 characters", () => {
    const result = validatePassword("Ab1cDe");
    expect(result).toBeTypeOf("string");
    expect(result).not.toBeNull();
  });

  it("returns an error string when uppercase is missing", () => {
    const result = validatePassword("nocapital1");
    expect(result).toBeTypeOf("string");
    expect(result).not.toBeNull();
  });

  it("returns an error string when lowercase is missing", () => {
    const result = validatePassword("NOLOWER1");
    expect(result).toBeTypeOf("string");
    expect(result).not.toBeNull();
  });

  it("returns an error string when a digit is missing", () => {
    const result = validatePassword("NoDigitPass");
    expect(result).toBeTypeOf("string");
    expect(result).not.toBeNull();
  });

  it("returns an error string for whitespace-only input", () => {
    const result = validatePassword("        ");
    expect(result).toBeTypeOf("string");
    expect(result).not.toBeNull();
  });

  it("error message mentions the password requirements", () => {
    const result = validatePassword("weak");
    expect(result).toContain("8 characters");
  });
});

// ─── PASSWORD_RULES ──────────────────────────────────────────────────────────

describe("PASSWORD_RULES", () => {
  it("exports exactly 4 rules", () => {
    expect(PASSWORD_RULES).toHaveLength(4);
  });

  it("each rule has a label string and a regex", () => {
    for (const rule of PASSWORD_RULES) {
      expect(typeof rule.label).toBe("string");
      expect(rule.regex).toBeInstanceOf(RegExp);
    }
  });

  it("length rule matches a string of 8+ chars and rejects 7", () => {
    const lengthRule = PASSWORD_RULES.find((r) => r.label.toLowerCase().includes("character"));
    expect(lengthRule).toBeDefined();
    expect(lengthRule!.regex.test("12345678")).toBe(true);
    expect(lengthRule!.regex.test("1234567")).toBe(false);
  });

  it("uppercase rule matches a string with an uppercase letter", () => {
    const rule = PASSWORD_RULES.find((r) => r.label.toLowerCase().includes("uppercase"));
    expect(rule).toBeDefined();
    expect(rule!.regex.test("A")).toBe(true);
    expect(rule!.regex.test("abcde")).toBe(false);
  });

  it("lowercase rule matches a string with a lowercase letter", () => {
    const rule = PASSWORD_RULES.find((r) => r.label.toLowerCase().includes("lowercase"));
    expect(rule).toBeDefined();
    expect(rule!.regex.test("a")).toBe(true);
    expect(rule!.regex.test("ABCDE")).toBe(false);
  });

  it("number rule matches a string with a digit", () => {
    const rule = PASSWORD_RULES.find((r) => r.label.toLowerCase().includes("number"));
    expect(rule).toBeDefined();
    expect(rule!.regex.test("1")).toBe(true);
    expect(rule!.regex.test("abcABC")).toBe(false);
  });
});
