import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";

const { mockRpc, mockReportError } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  mockReportError: vi.fn(),
}));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc: mockRpc }) }));
vi.mock("@/lib/observability", () => ({ reportError: mockReportError }));
vi.mock("@/lib/admin/server-actions", () => ({}));

import { adminUsersKeys } from "@repo/hooks";
import {
  useUpdateUserRole,
  useDeactivateUser,
  useReactivateUser,
} from "@/lib/hooks/use-admin-users";

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client }, children);

const hookOf = <T>(useHook: () => T) => renderHook(useHook, { wrapper }).result;

const changeRole = () => {
  const result = hookOf(useUpdateUserRole);
  result.current.mutate({ userId: "user-1", newRole: "admin", expectedUpdatedAt: "version-1" });
  return result;
};
const deactivate = () => {
  const result = hookOf(useDeactivateUser);
  result.current.mutate("user-1");
  return result;
};
const reactivate = () => {
  const result = hookOf(useReactivateUser);
  result.current.mutate("user-1");
  return result;
};

beforeEach(() => {
  vi.clearAllMocks();
  client = new QueryClient();
});

describe("changing a user", () => {
  it.each([
    [
      "update_user_app_role",
      changeRole,
      { p_user_id: "user-1", p_new_role: "admin", p_expected_updated_at: "version-1" },
      { id: "user-1", updated_at: "version-2" },
    ],
    ["deactivate_user", deactivate, { p_user_id: "user-1" }, { status: "ok", user_id: "user-1" }],
    ["reactivate_user", reactivate, { p_user_id: "user-1" }, { status: "ok", user_id: "user-1" }],
  ])("%s asks the database for that user only", async (name, change, args, reply) => {
    mockRpc.mockResolvedValue({ data: reply, error: null });
    const result = change();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockRpc).toHaveBeenCalledExactlyOnceWith(name, args);
  });

  it.each([
    ["update_user_app_role", changeRole],
    ["deactivate_user", deactivate],
    ["reactivate_user", reactivate],
  ])("%s says that a service is down, reports it and refreshes the list", async (_name, change) => {
    mockRpc.mockResolvedValue({ data: null, error: { code: "PGRST000", message: "down" } });
    client.setQueryData(adminUsersKeys.all, []);
    const result = change();
    await waitFor(() => expect(result.current.error).toMatchObject({ code: "unavailable" }));
    expect(client.getQueryState(adminUsersKeys.all)?.isInvalidated).toBe(true);
    expect(mockReportError).toHaveBeenCalledOnce();
  });

  it.each([
    ["update_user_app_role", changeRole, "cannot_change_own_role"],
    ["deactivate_user", deactivate, "cannot_deactivate_self"],
  ])(
    "%s explains a refusal on the admin's own account, and does not report it",
    async (name, change, code) => {
      mockRpc.mockImplementation(async (called: string) =>
        called === name
          ? { data: null, error: { code: "42501", message: "raw" } }
          : { data: "user-1", error: null },
      );
      const result = change();
      await waitFor(() => expect(result.current.error).toMatchObject({ code }));
      expect(mockReportError).not.toHaveBeenCalled();
    },
  );

  it("fails when the reply has no version, which the next save needs to detect a conflict", async () => {
    mockRpc.mockResolvedValue({ data: { id: "user-1" }, error: null });
    const result = changeRole();
    await waitFor(() =>
      expect(result.current.error?.cause).toMatchObject({
        message: "Unexpected reply from update_user_app_role: updated_at invalid_type",
      }),
    );
  });
});
