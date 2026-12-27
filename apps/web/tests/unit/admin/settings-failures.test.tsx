import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { AppError } from "@repo/db/errors";

const { settings, flags, updateProfile, auditLogs, setFlagAction, upsertAction } = vi.hoisted(
  () => ({
    settings: vi.fn(),
    flags: vi.fn(),
    updateProfile: vi.fn(),
    auditLogs: vi.fn(),
    setFlagAction: vi.fn(),
    upsertAction: vi.fn(),
  }),
);

vi.mock("@repo/hooks", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAppSettings: settings,
  useNotificationFlags: flags,
  useUpdateProfile: () => ({ mutate: updateProfile }),
  useAdminAuditLogs: auditLogs,
}));
vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/actions/notification-flags", () => ({
  updateNotificationFlagAction: setFlagAction,
}));
vi.mock("@/lib/actions/app-settings", () => ({ upsertAppSettingAction: upsertAction }));
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "light", setTheme: vi.fn() }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AppearanceSettings } from "@/components/account/appearance-settings";
import { AdminAuditLogTable } from "@/components/admin/admin-audit-log-table";
import { NotificationsTabContent } from "@/components/admin/settings-tabs/notifications-tab";
import { SignInMethodsCard } from "@/components/admin/settings-tabs/sign-in-methods-card";
import { toast } from "@/components/ui/sonner";
import { actionFail } from "@/lib/actions/types";

const FORBIDDEN = "You don't have permission to perform this action.";

function open(screenUnderTest: ReactNode) {
  render(
    <NuqsTestingAdapter>
      <QueryClientProvider client={new QueryClient()}>{screenUnderTest}</QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

const expectToastWith = (reason: string) =>
  waitFor(() =>
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      expect.any(String),
      expect.objectContaining({ description: reason }),
    ),
  );

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

beforeEach(() => vi.clearAllMocks());

describe("a settings screen that fails says why", () => {
  it("when the theme is not saved", async () => {
    updateProfile.mockImplementation((_input, { onError }) => onError(new AppError("forbidden")));
    open(<AppearanceSettings />);
    fireEvent.click(await screen.findByLabelText("Dark"));
    await expectToastWith(FORBIDDEN);
  });

  it("when a notification is not switched", async () => {
    flags.mockReturnValue({ data: { email_welcome_enabled: true }, isLoading: false });
    setFlagAction.mockResolvedValue(actionFail("forbidden"));
    open(<NotificationsTabContent />);
    fireEvent.click(screen.getByLabelText("Welcome email"));
    await expectToastWith(FORBIDDEN);
  });

  it("when a sign-in method is not switched", async () => {
    settings.mockReturnValue({
      data: [{ key: "auth_magic_link_enabled", value: false }],
      isLoading: false,
    });
    upsertAction.mockResolvedValue(actionFail("forbidden"));
    open(<SignInMethodsCard />);
    fireEvent.click(screen.getByLabelText("Magic link (passwordless)"));
    await expectToastWith(FORBIDDEN);
  });

  it("when the audit log does not load", () => {
    const error = new AppError("forbidden");
    auditLogs.mockReturnValue({ isError: true, error, isLoading: false, refetch: vi.fn() });
    open(<AdminAuditLogTable />);
    expect(screen.getByRole("alert")).toHaveTextContent(FORBIDDEN);
  });
});
