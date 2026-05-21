/**
 * Unit tests for audit constants (AUDIT_ACTIONS, ENTITY_TYPES).
 * Verifies exported keys, value format, and type assignability.
 */

import { describe, it, expect } from "vitest";
import {
  AUDIT_ACTIONS,
  AUTH_EVENT_ACTIONS,
  ENTITY_TYPES,
  type AuditAction,
  type EntityType,
} from "@/lib/audit/types";

const EXPECTED_ACTION_KEYS = [
  // Auth events (self-service, bare snake_case)
  "LOGIN",
  "SIGNUP",
  "LOGOUT",
  "PASSWORD_RESET_REQUESTED",
  "PASSWORD_RESET_COMPLETED",
  "PASSWORD_CHANGED",
  "PASSWORD_REAUTH_FAILED",
  "PASSWORD_SIGNOUT_OTHERS_FAILED",
  "PASSWORD_UPDATE_FAILED",
  "EMAIL_CHANGE_REQUESTED",
  "EMAIL_REAUTH_FAILED",
  "EMAIL_UPDATE_FAILED",
  "MAGIC_LINK_REQUEST",
  // User lifecycle (dotted form)
  "PROFILE_CREATED",
  "PROFILE_UPDATED",
  "USER_SIGNUP",
  "USER_DEACTIVATED",
  "USER_REACTIVATED",
  "USER_DELETED",
  "ROLE_CHANGED",
  "USER_PASSWORD_CHANGED_LEGACY",
  "USER_EMAIL_CHANGE_REQUESTED_LEGACY",
  "USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN",
  "USER_PASSWORD_RESET_LINK_GENERATED_BY_ADMIN",
  "USER_EMAIL_CHANGED_BY_ADMIN",
  // Settings
  "SETTING_UPDATED",
];

/**
 * Auth events that flow through logAuthEvent (session cookie still present).
 * LOGOUT is excluded: the route in /api/auth/logout calls logAudit directly
 * with AUDIT_ACTIONS.LOGOUT because the session is gone after signOut.
 */
const AUTH_EVENT_VALUES = new Set<string>([
  "login",
  "signup",
  "password_reset_requested",
  "password_reset_completed",
  "password_changed",
  "password_reauth_failed",
  "password_signout_others_failed",
  "password_update_failed",
  "email_change_requested",
  "email_reauth_failed",
  "email_update_failed",
  "magic_link_request",
]);

/** Bare snake_case values that are auth-shaped but NOT routed through logAuthEvent. */
const BARE_AUTH_NON_EVENT_VALUES = new Set<string>(["logout"]);

describe("AUDIT_ACTIONS", () => {
  it("exports all expected action keys", () => {
    for (const key of EXPECTED_ACTION_KEYS) {
      expect(AUDIT_ACTIONS).toHaveProperty(key);
    }
  });

  it("has no unexpected extra keys beyond the declared set", () => {
    expect(Object.keys(AUDIT_ACTIONS)).toHaveLength(EXPECTED_ACTION_KEYS.length);
  });

  it("auth event values are bare snake_case (no dot); user/admin lifecycle uses domain.action", () => {
    for (const value of Object.values(AUDIT_ACTIONS)) {
      if (AUTH_EVENT_VALUES.has(value) || BARE_AUTH_NON_EVENT_VALUES.has(value)) {
        expect(value).toMatch(/^[a-z_]+$/);
      } else {
        expect(value).toMatch(/^[a-z_]+\.[a-z_]+$/);
      }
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

  it("LOGIN, SIGNUP, LOGOUT keep the canonical auth event values", () => {
    expect(AUDIT_ACTIONS.LOGIN).toBe("login");
    expect(AUDIT_ACTIONS.SIGNUP).toBe("signup");
    expect(AUDIT_ACTIONS.LOGOUT).toBe("logout");
  });

  it("AuditAction type accepts any AUDIT_ACTIONS value", () => {
    const action: AuditAction = AUDIT_ACTIONS.USER_DEACTIVATED;
    expect(action).toBe("user.deactivated");
  });
});

describe("AUTH_EVENT_ACTIONS", () => {
  it("contains every value declared in AUTH_EVENT_VALUES", () => {
    expect(new Set(AUTH_EVENT_ACTIONS)).toEqual(AUTH_EVENT_VALUES);
  });

  it("every entry is an AUDIT_ACTIONS value (subset relationship)", () => {
    const auditValues = new Set<string>(Object.values(AUDIT_ACTIONS));
    for (const value of AUTH_EVENT_ACTIONS) {
      expect(auditValues.has(value)).toBe(true);
    }
  });
});

describe("ENTITY_TYPES", () => {
  it("exports all expected entity type keys", () => {
    const expectedKeys = ["USER", "SETTING", "ORGANIZATION", "AUTH"];

    for (const key of expectedKeys) {
      expect(ENTITY_TYPES).toHaveProperty(key);
    }
  });

  it("has no unexpected extra keys beyond the declared set", () => {
    expect(Object.keys(ENTITY_TYPES)).toHaveLength(4);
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

  it("AUTH value is auth", () => {
    expect(ENTITY_TYPES.AUTH).toBe("auth");
  });

  it("EntityType type accepts any ENTITY_TYPES value", () => {
    const entityType: EntityType = ENTITY_TYPES.USER;
    expect(entityType).toBe("user");
  });
});
