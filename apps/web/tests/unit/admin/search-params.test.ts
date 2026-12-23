import { createLoader } from "nuqs/server";
import { describe, expect, it } from "vitest";
import {
  adminAuditLogsSearchParams,
  toAdminAuditLogsParams,
} from "@/app/(app)/admin/audit-logs/search-params";
import { adminUsersSearchParams, toAdminUsersParams } from "@/app/(app)/admin/users/search-params";

const loadUsers = createLoader(adminUsersSearchParams);
const loadAuditLogs = createLoader(adminAuditLogsSearchParams);

describe("a search text in the URL with spaces around it", () => {
  const url = "?search=%20ada%20";

  it("is searched without them in the users list", () => {
    expect(toAdminUsersParams(loadUsers(url)).search).toBe("ada");
  });

  it("is searched without them in the audit log", () => {
    expect(toAdminAuditLogsParams(loadAuditLogs(url)).search).toBe("ada");
  });
});
