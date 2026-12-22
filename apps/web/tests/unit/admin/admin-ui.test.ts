/**
 * Unit tests for Phase 16 admin portal pure logic.
 *
 * Covers:
 * - adminKeys query key factory (P0)
 * - getActionVariant badge mapping (P0)
 * - column definitions shape (P1)
 */

import { describe, it, expect } from "vitest";

// ---------------------------------------------------------------------------
// P0: adminKeys query key factory
// ---------------------------------------------------------------------------

import { adminUsersKeys, adminAuditLogsKeys } from "@repo/hooks";

describe("adminUsersKeys", () => {
  it("all returns the base admin users key", () => {
    expect(adminUsersKeys.all).toEqual(["admin", "users"]);
  });

  it("list() with no filters returns the base key", () => {
    const key = adminUsersKeys.list();
    expect(key[0]).toBe("admin");
    expect(key[1]).toBe("users");
    expect(key[2]).toBeUndefined();
  });

  it("list() with a filter object includes the filter as the third element", () => {
    const filters = { search: "alice", role: "admin" };
    const key = adminUsersKeys.list(filters);
    expect(key).toEqual(["admin", "users", filters]);
  });

  it("same filter object produces referentially equal key (same reference)", () => {
    const filters = { search: "bob" };
    const key = adminUsersKeys.list(filters);
    expect(key[key.length - 1]).toBe(filters);
  });
});

describe("adminAuditLogsKeys", () => {
  it("all returns the base admin audit-logs key", () => {
    expect(adminAuditLogsKeys.all).toEqual(["admin", "audit-logs"]);
  });

  it("list() with no filters returns the base key", () => {
    const key = adminAuditLogsKeys.list();
    expect(key[0]).toBe("admin");
    expect(key[1]).toBe("audit-logs");
    expect(key[2]).toBeUndefined();
  });

  it("list() with a filter object includes the filter as the third element", () => {
    const filters = {
      cursor: null,
      pageSize: 10,
      userId: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      action: "profile.updated",
      entityType: "user",
      dateFrom: "2025-01-01T00:00:00Z",
      dateTo: "2025-01-31T23:59:59Z",
    };
    const key = adminAuditLogsKeys.list(filters);
    expect(key).toEqual(["admin", "audit-logs", filters]);
  });

  it("adminUsersKeys and adminAuditLogsKeys produce distinct keys", () => {
    const usersKey = adminUsersKeys.list({ role: "admin" });
    const logsKey = adminAuditLogsKeys.list({ action: "profile.updated" });
    expect(usersKey[1]).not.toBe(logsKey[1]);
  });
});

// ---------------------------------------------------------------------------
// P0: getActionVariant
// ---------------------------------------------------------------------------

import { getActionVariant } from "@/lib/admin/utils";

describe("getActionVariant", () => {
  it.each([
    ["user.signup", "success"],
    ["profile.created", "success"],
    ["user.reactivated", "success"],
    ["user.deactivated", "destructive"],
    ["user.deleted", "destructive"],
    ["user.role_changed", "warning"],
    ["user.profile_updated", "secondary"],
    ["setting.updated", "secondary"],
    ["login", "secondary"],
  ])("maps %s to %s", (action, variant) => {
    expect(getActionVariant(action)).toBe(variant);
  });
});

// ---------------------------------------------------------------------------
// P1: Column definition shapes
// ---------------------------------------------------------------------------

import type { ColumnDef } from "@tanstack/react-table";
import type { AuditLogEntry } from "@repo/hooks";
import type { AdminUser } from "@/lib/hooks/use-admin-users";

// Dynamic imports to avoid "use client" module evaluation issues in jsdom.
// We only need the exported arrays, not the React rendering.
import { columns as auditLogColumns } from "@/app/(app)/admin/audit-logs/columns";
import { columns as usersColumns } from "@/app/(app)/admin/users/columns";

describe("audit-log columns", () => {
  it("exports an array", () => {
    expect(Array.isArray(auditLogColumns)).toBe(true);
  });

  it("has exactly 5 columns", () => {
    expect(auditLogColumns).toHaveLength(5);
  });

  it("includes a timestamp column with accessorKey createdAt", () => {
    const col = auditLogColumns.find(
      (c) => (c as ColumnDef<AuditLogEntry> & { id?: string }).id === "timestamp",
    );
    expect(col).toBeDefined();
    expect((col as ColumnDef<AuditLogEntry> & { accessorKey?: string }).accessorKey).toBe(
      "createdAt",
    );
  });

  it("includes an action column with accessorKey action", () => {
    const col = auditLogColumns.find(
      (c) => (c as ColumnDef<AuditLogEntry> & { id?: string }).id === "action",
    );
    expect(col).toBeDefined();
    expect((col as ColumnDef<AuditLogEntry> & { accessorKey?: string }).accessorKey).toBe("action");
  });

  it("includes a user column", () => {
    const col = auditLogColumns.find(
      (c) => (c as ColumnDef<AuditLogEntry> & { id?: string }).id === "user",
    );
    expect(col).toBeDefined();
  });

  it("includes an entity column", () => {
    const col = auditLogColumns.find(
      (c) => (c as ColumnDef<AuditLogEntry> & { id?: string }).id === "entity",
    );
    expect(col).toBeDefined();
  });
});

describe("users columns", () => {
  it("exports an array", () => {
    expect(Array.isArray(usersColumns)).toBe(true);
  });

  it("has exactly 7 columns", () => {
    expect(usersColumns).toHaveLength(7);
  });

  it("includes a role column with accessorKey appRole", () => {
    const col = usersColumns.find(
      (c) => (c as ColumnDef<AdminUser> & { id?: string }).id === "role",
    );
    expect(col).toBeDefined();
    expect((col as ColumnDef<AdminUser> & { accessorKey?: string }).accessorKey).toBe("appRole");
  });

  it("includes a status column with accessorKey isActive", () => {
    const col = usersColumns.find(
      (c) => (c as ColumnDef<AdminUser> & { id?: string }).id === "status",
    );
    expect(col).toBeDefined();
    expect((col as ColumnDef<AdminUser> & { accessorKey?: string }).accessorKey).toBe("isActive");
  });

  it("includes a joined column with accessorKey createdAt", () => {
    const col = usersColumns.find(
      (c) => (c as ColumnDef<AdminUser> & { id?: string }).id === "joined",
    );
    expect(col).toBeDefined();
    expect((col as ColumnDef<AdminUser> & { accessorKey?: string }).accessorKey).toBe("createdAt");
  });

  it("includes an actions column with enableHiding false", () => {
    const col = usersColumns.find(
      (c) => (c as ColumnDef<AdminUser> & { id?: string }).id === "actions",
    );
    expect(col).toBeDefined();
    expect((col as ColumnDef<AdminUser> & { enableHiding?: boolean }).enableHiding).toBe(false);
  });
});
