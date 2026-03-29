/**
 * Unit tests for audit constants (AUDIT_ACTIONS, ENTITY_TYPES).
 * Verifies exported keys, value format, and type assignability.
 */

import { describe, it, expect } from "vitest";
import { AUDIT_ACTIONS, ENTITY_TYPES, type AuditAction, type EntityType } from "@/lib/audit/types";

describe("AUDIT_ACTIONS", () => {
  it("exports all expected action keys", () => {
    const expectedKeys = [
      "USER_DEACTIVATED",
      "USER_REACTIVATED",
      "USER_DELETED",
      "ROLE_CHANGED",
      "SETTING_UPDATED",
      "PROFILE_UPDATED",
      "PASSWORD_CHANGED",
      "EMAIL_CHANGE_REQUESTED",
      "SESSION_REVOKED",
      "ACCOUNT_DEACTIVATED",
    ];

    for (const key of expectedKeys) {
      expect(AUDIT_ACTIONS).toHaveProperty(key);
    }
  });

  it("has no unexpected extra keys beyond the declared set", () => {
    const declaredKeys = [
      "USER_DEACTIVATED",
      "USER_REACTIVATED",
      "USER_DELETED",
      "ROLE_CHANGED",
      "SETTING_UPDATED",
      "PROFILE_UPDATED",
      "PASSWORD_CHANGED",
      "EMAIL_CHANGE_REQUESTED",
      "SESSION_REVOKED",
      "ACCOUNT_DEACTIVATED",
    ];

    expect(Object.keys(AUDIT_ACTIONS)).toHaveLength(declaredKeys.length);
  });

  it("all values follow the domain.action format (contain a dot)", () => {
    for (const value of Object.values(AUDIT_ACTIONS)) {
      expect(value).toMatch(/^[a-z_]+\.[a-z_]+$/);
    }
  });

  it("all values are non-empty strings", () => {
    for (const value of Object.values(AUDIT_ACTIONS)) {
      expect(typeof value).toBe("string");
      expect(value.length).toBeGreaterThan(0);
    }
  });

  it("USER_DEACTIVATED value is user.deactivated", () => {
    expect(AUDIT_ACTIONS.USER_DEACTIVATED).toBe("user.deactivated");
  });

  it("USER_REACTIVATED value is user.reactivated", () => {
    expect(AUDIT_ACTIONS.USER_REACTIVATED).toBe("user.reactivated");
  });

  it("ROLE_CHANGED value is user.role_changed", () => {
    expect(AUDIT_ACTIONS.ROLE_CHANGED).toBe("user.role_changed");
  });

  it("ACCOUNT_DEACTIVATED value is user.account_deactivated", () => {
    expect(AUDIT_ACTIONS.ACCOUNT_DEACTIVATED).toBe("user.account_deactivated");
  });

  it("AuditAction type accepts any AUDIT_ACTIONS value", () => {
    // Compile-time check: every value must be assignable to AuditAction
    const action: AuditAction = AUDIT_ACTIONS.USER_DEACTIVATED;
    expect(action).toBe("user.deactivated");
  });
});

describe("ENTITY_TYPES", () => {
  it("exports all expected entity type keys", () => {
    const expectedKeys = ["USER", "SETTING", "ORGANIZATION"];

    for (const key of expectedKeys) {
      expect(ENTITY_TYPES).toHaveProperty(key);
    }
  });

  it("has no unexpected extra keys beyond the declared set", () => {
    expect(Object.keys(ENTITY_TYPES)).toHaveLength(3);
  });

  it("all values are non-empty lowercase strings", () => {
    for (const value of Object.values(ENTITY_TYPES)) {
      expect(typeof value).toBe("string");
      expect(value.length).toBeGreaterThan(0);
      expect(value).toBe(value.toLowerCase());
    }
  });

  it("USER value is user", () => {
    expect(ENTITY_TYPES.USER).toBe("user");
  });

  it("SETTING value is setting", () => {
    expect(ENTITY_TYPES.SETTING).toBe("setting");
  });

  it("ORGANIZATION value is organization", () => {
    expect(ENTITY_TYPES.ORGANIZATION).toBe("organization");
  });

  it("EntityType type accepts any ENTITY_TYPES value", () => {
    // Compile-time check: every value must be assignable to EntityType
    const entityType: EntityType = ENTITY_TYPES.USER;
    expect(entityType).toBe("user");
  });
});
