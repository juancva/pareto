import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { settings, upsert } = vi.hoisted(() => ({ settings: vi.fn(), upsert: vi.fn() }));

vi.mock("@repo/hooks", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAppSettings: settings,
}));
vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/settings/server-actions", () => ({ updateAppSettingAction: upsert }));

import { AppError, ERROR_TEXT } from "@repo/db/errors";
import { toast } from "@/components/ui/sonner";
import { NotificationsTabContent } from "@/components/admin/settings-tabs/notifications-tab";
import { actionOk } from "@/lib/actions/types";

const renderTab = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationsTabContent />
    </QueryClientProvider>,
  );

const welcomeEmail = (value: boolean) => [
  { key: "email_welcome_enabled", value, updatedAt: "version-1" },
];
const welcome = () => screen.getByRole("switch", { name: "Welcome email" });

beforeEach(() => vi.clearAllMocks());

describe("NotificationsTabContent", () => {
  it("locks the switch only while its change is being saved", async () => {
    const saving = Promise.withResolvers<unknown>();
    upsert.mockReturnValue(saving.promise);
    settings.mockReturnValue({ data: welcomeEmail(false), isLoading: false });
    renderTab();

    expect(welcome()).not.toBeChecked();
    fireEvent.click(welcome());
    await waitFor(() => expect(welcome()).toBeDisabled());
    expect(upsert).toHaveBeenCalledExactlyOnceWith({
      key: "email_welcome_enabled",
      value: true,
      expectedUpdatedAt: "version-1",
    });

    saving.resolve(actionOk(null));
    await waitFor(() => expect(welcome()).toBeEnabled());
  });

  it.each([
    [true, "Welcome email turned on."],
    [false, "Welcome email turned off."],
  ])("confirms the change to %s", async (value, text) => {
    upsert.mockResolvedValue(actionOk(null));
    settings.mockReturnValue({ data: welcomeEmail(!value), isLoading: false });
    renderTab();
    fireEvent.click(welcome());
    await waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith(text));
  });

  it.each([
    ["while it loads", { error: null, isLoading: true }],
    ["when it fails", { error: new AppError("network"), isLoading: false }],
  ])("shows no switch %s", (_name, state) => {
    settings.mockReturnValue({ data: undefined, ...state });
    renderTab();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryAllByRole("alert")).toHaveLength(state.error ? 1 : 0);
  });

  it("explains a setting without a row, and shows no switch", () => {
    settings.mockReturnValue({ data: [], error: null });
    renderTab();
    expect(screen.getByRole("alert")).toHaveTextContent("email_welcome_enabled");
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("keeps the switches when a refresh fails, and offers to retry", () => {
    const refetch = vi.fn();
    settings.mockReturnValue({
      data: welcomeEmail(true),
      error: new AppError("network"),
      refetch,
    });
    renderTab();
    expect(welcome()).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent(ERROR_TEXT.network);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
