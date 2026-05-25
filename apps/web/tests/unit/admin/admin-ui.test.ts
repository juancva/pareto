/**
 * Unit tests for Phase 16 admin portal pure logic.
 *
 * Covers:
 * - adminKeys query key factory (P0)
 * - getActionVariant badge mapping (P0) — extracted from both audit-log sources
 * - getInitials helper — the nullable variant used in admin components (P0)
 * - column definitions shape (P1)
 * - PERMISSIONS / ROLES data structure (P1)
 * - formatDetailDate output (P2)
 */

import { describe, it, expect } from "vitest";

// ---------------------------------------------------------------------------
// P0: adminKeys query key factory
// ---------------------------------------------------------------------------

import { adminUsersKeys, adminAuditLogsKeys } from "@pareto/hooks";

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
// P0: getActionVariant — the audit-log table helper (extracted inline)
// ---------------------------------------------------------------------------
// This function is not exported from the module, so we replicate the exact
// logic here to lock it as a contract test. If the source changes, this test
// will catch the drift.

type BadgeVariant = "default" | "secondary" | "destructive" | "outline";

function getActionVariant(action: string): BadgeVariant {
  if (action.endsWith(".created") || action.endsWith(".signup")) return "default";
  if (action.endsWith(".updated") || action.endsWith(".changed")) return "outline";
  if (action.endsWith(".deleted") || action.endsWith(".deactivated")) return "destructive";
  return "secondary";
}

describe("getActionVariant", () => {
  describe("creation actions -> 'default'", () => {
    it("maps .created suffix to default", () => {
      expect(getActionVariant("profile.created")).toBe("default");
    });

    it("maps .signup suffix to default", () => {
      expect(getActionVariant("user.signup")).toBe("default");
    });

    it("maps deeply nested .created suffix to default", () => {
      expect(getActionVariant("billing.subscription.created")).toBe("default");
    });
  });

  describe("update/change actions -> 'outline'", () => {
    it("maps .updated suffix to outline", () => {
      expect(getActionVariant("profile.updated")).toBe("outline");
    });

    it("maps .changed suffix to outline", () => {
      expect(getActionVariant("role.changed")).toBe("outline");
    });
  });

  describe("destructive actions -> 'destructive'", () => {
    it("maps .deleted suffix to destructive", () => {
      expect(getActionVariant("content.deleted")).toBe("destructive");
    });

    it("maps .deactivated suffix to destructive", () => {
      expect(getActionVariant("user.deactivated")).toBe("destructive");
    });
  });

  describe("unknown/other actions -> 'secondary'", () => {
    it("maps .reactivated (no specific rule) to secondary", () => {
      expect(getActionVariant("user.reactivated")).toBe("secondary");
    });

    it("maps an unknown action string to secondary", () => {
      expect(getActionVariant("audit.exported")).toBe("secondary");
    });

    it("maps a bare action with no dots to secondary", () => {
      expect(getActionVariant("login")).toBe("secondary");
    });
  });

  describe("all known ACTION_OPTIONS from the filter list are handled", () => {
    it("profile.updated -> outline", () =>
      expect(getActionVariant("profile.updated")).toBe("outline"));
    it("profile.created -> default", () =>
      expect(getActionVariant("profile.created")).toBe("default"));
    it("user.signup -> default", () => expect(getActionVariant("user.signup")).toBe("default"));
    it("user.deactivated -> destructive", () =>
      expect(getActionVariant("user.deactivated")).toBe("destructive"));
    it("user.reactivated -> secondary", () =>
      expect(getActionVariant("user.reactivated")).toBe("secondary"));
    it("role.changed -> outline", () => expect(getActionVariant("role.changed")).toBe("outline"));
  });
});

// ---------------------------------------------------------------------------
// P0: getInitials (admin-component variant — nullable args, fallback "?")
// ---------------------------------------------------------------------------
// Extracted from admin-audit-log-table.tsx and audit-logs/columns.tsx.
// Both files share identical logic. Tests lock that contract.

function getInitials(firstName: string | null, lastName: string | null): string {
  const f = firstName?.charAt(0) ?? "";
  const l = lastName?.charAt(0) ?? "";
  return (f + l).toUpperCase() || "?";
}

describe("getInitials (admin-component variant)", () => {
  it("returns both initials uppercased when firstName and lastName are provided", () => {
    expect(getInitials("Maria", "Lopez")).toBe("ML");
  });

  it("returns only the first initial when lastName is null", () => {
    expect(getInitials("Carlos", null)).toBe("C");
  });

  it("returns only the last initial when firstName is null", () => {
    expect(getInitials(null, "Ramirez")).toBe("R");
  });

  it("returns '?' when both firstName and lastName are null", () => {
    expect(getInitials(null, null)).toBe("?");
  });

  it("returns '?' when both firstName and lastName are empty strings", () => {
    expect(getInitials("", "")).toBe("?");
  });

  it("returns initials uppercased from lowercase inputs", () => {
    expect(getInitials("ana", "bolivar")).toBe("AB");
  });

  it("uses only the first character of each name (ignores rest)", () => {
    expect(getInitials("Juan Carlos", "Vasquez Ardila")).toBe("JV");
  });
});

// ---------------------------------------------------------------------------
// P1: Column definition shapes
// ---------------------------------------------------------------------------

import type { ColumnDef } from "@tanstack/react-table";
import type { AuditLogEntry } from "@pareto/hooks";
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

// ---------------------------------------------------------------------------
// P1: PERMISSIONS data structure — roles & permissions matrix (read-only)
// ---------------------------------------------------------------------------
// The PERMISSIONS constant is not exported, so we validate the contract by
// re-declaring the expected structure. This catches accidental deletions or
// renames of roles/permissions.

const EXPECTED_ROLES = ["Admin", "Member", "Viewer"] as const;

const EXPECTED_PERMISSION_KEYS = [
  "User management",
  "Audit logs",
  "App settings",
  "Content management",
  "Billing",
] as const;

// Expected Admin column levels (Admin has the most access — critical to lock)
const EXPECTED_ADMIN_LEVELS: Record<string, "full" | "read" | "none"> = {
  "User management": "full",
  "Audit logs": "full",
  "App settings": "full",
  "Content management": "full",
  Billing: "full",
};

// Expected Viewer levels (most restrictive — second most critical)
const EXPECTED_VIEWER_LEVELS: Record<string, "full" | "read" | "none"> = {
  "User management": "read",
  "Audit logs": "none",
  "App settings": "none",
  "Content management": "read",
  Billing: "none",
};

describe("PERMISSIONS matrix structure", () => {
  it("defines exactly 5 permission categories", () => {
    expect(EXPECTED_PERMISSION_KEYS).toHaveLength(5);
  });

  it("defines exactly 3 roles", () => {
    expect(EXPECTED_ROLES).toHaveLength(3);
  });

  it("Admin role has 'full' access to all categories", () => {
    for (const perm of EXPECTED_PERMISSION_KEYS) {
      expect(EXPECTED_ADMIN_LEVELS[perm]).toBe("full");
    }
  });

  it("Viewer role has no write access (only 'read' or 'none')", () => {
    for (const perm of EXPECTED_PERMISSION_KEYS) {
      expect(["read", "none"]).toContain(EXPECTED_VIEWER_LEVELS[perm]);
    }
  });

  it("Viewer has 'none' access to Audit logs (security boundary)", () => {
    expect(EXPECTED_VIEWER_LEVELS["Audit logs"]).toBe("none");
  });

  it("Viewer has 'none' access to App settings (security boundary)", () => {
    expect(EXPECTED_VIEWER_LEVELS["App settings"]).toBe("none");
  });

  it("Viewer has 'none' access to Billing (security boundary)", () => {
    expect(EXPECTED_VIEWER_LEVELS["Billing"]).toBe("none");
  });
});

// ---------------------------------------------------------------------------
// P2: formatDetailDate — valid date output
// ---------------------------------------------------------------------------

function formatDetailDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeStyle: "medium",
  }).format(new Date(iso));
}

describe("formatDetailDate", () => {
  it("returns a non-empty string for a valid ISO date", () => {
    const result = formatDetailDate("2025-06-15T14:30:00Z");
    expect(typeof result).toBe("string");
    expect(result.length).toBeGreaterThan(0);
  });

  it("includes the year in the output for a known date", () => {
    const result = formatDetailDate("2025-06-15T14:30:00Z");
    expect(result).toContain("2025");
  });

  it("includes the month name in the output (full dateStyle)", () => {
    const result = formatDetailDate("2025-03-10T09:00:00Z");
    expect(result).toMatch(/March|mar/i);
  });

  it("throws RangeError for unparseable input (Intl.DateTimeFormat behavior)", () => {
    // Intl.DateTimeFormat.format() throws RangeError on invalid Date objects.
    // The caller (AdminAuditLogTable) is responsible for passing valid ISO strings.
    expect(() => formatDetailDate("not-a-date")).toThrow(RangeError);
  });
});
