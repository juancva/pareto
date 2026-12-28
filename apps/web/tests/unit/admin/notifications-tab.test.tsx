import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { flags, setFlagAction } = vi.hoisted(() => ({ flags: vi.fn(), setFlagAction: vi.fn() }));

vi.mock("@repo/hooks", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNotificationFlags: flags,
}));
vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/actions/notification-flags", () => ({
  updateNotificationFlagAction: setFlagAction,
}));

import { AppError, ERROR_TEXT } from "@repo/db/errors";
import { NotificationsTabContent } from "@/components/admin/settings-tabs/notifications-tab";
import { actionOk } from "@/lib/actions/types";

const renderTab = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NotificationsTabContent />
    </QueryClientProvider>,
  );

const welcome = () => screen.getByRole("switch", { name: "Welcome email" });

beforeEach(() => vi.clearAllMocks());

describe("NotificationsTabContent", () => {
  it("locks the switch only while its change is being saved", async () => {
    const saving = Promise.withResolvers<unknown>();
    setFlagAction.mockReturnValue(saving.promise);
    flags.mockReturnValue({ data: { email_welcome_enabled: false }, isLoading: false });
    renderTab();

    expect(welcome()).not.toBeChecked();
    fireEvent.click(welcome());
    await waitFor(() => expect(welcome()).toBeDisabled());
    expect(setFlagAction).toHaveBeenCalledExactlyOnceWith({
      key: "email_welcome_enabled",
      value: true,
    });

    saving.resolve(actionOk(null));
    await waitFor(() => expect(welcome()).toBeEnabled());
  });

  it("shows the emails that cannot be turned off as on and locked", () => {
    flags.mockReturnValue({ data: { email_welcome_enabled: true }, isLoading: false });
    renderTab();
    for (const name of ["Password reset", "Magic link sign-in"]) {
      expect(screen.getByRole("switch", { name })).toBeChecked();
      expect(screen.getByRole("switch", { name })).toBeDisabled();
      expect(
        screen.getByRole("button", { name: `Why ${name} can't be turned off` }),
      ).toBeInTheDocument();
    }
  });

  it.each([
    ["while it loads", { error: null, isLoading: true }],
    ["when it fails", { error: new AppError("network"), isLoading: false }],
  ])("shows no switch %s", (_name, state) => {
    flags.mockReturnValue({ data: undefined, ...state });
    renderTab();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryAllByRole("alert")).toHaveLength(state.error ? 1 : 0);
  });

  it("keeps the switches when a refresh fails, and offers to retry", () => {
    const refetch = vi.fn();
    flags.mockReturnValue({
      data: { email_welcome_enabled: true },
      error: new AppError("network"),
      refetch,
    });
    renderTab();
    expect(welcome()).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent(ERROR_TEXT.network);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
