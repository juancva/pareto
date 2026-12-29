import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { upsert, rpc, toastError } = vi.hoisted(() => ({
  upsert: vi.fn(),
  rpc: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => {
    const channel = { on: () => channel, subscribe: () => channel };
    const auth = {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    };
    return { rpc, auth, channel: () => channel, removeChannel: vi.fn() };
  },
}));
vi.mock("@/lib/settings/server-actions", () => ({ updateAppSettingAction: upsert }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));

import { ERROR_TEXT } from "@repo/db/errors";
import { SignInMethodsCard } from "@/components/admin/settings-tabs/sign-in-methods-card";

beforeEach(() => {
  vi.clearAllMocks();
  upsert.mockResolvedValue({ data: null, error: null });
});

let client: QueryClient;

const savedAs = (value: boolean, updated_at: string) => ({
  data: [{ key: "auth_magic_link_enabled", value, description: null, updated_at }],
  error: null,
});

async function renderCard(value: boolean) {
  rpc.mockResolvedValue(savedAs(value, "version-1"));
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  render(<SignInMethodsCard />, { wrapper });
  return screen.findByRole("switch");
}

it("enables the method on the version that is on screen", async () => {
  fireEvent.click(await renderCard(false));
  await waitFor(() => expect(upsert).toHaveBeenCalled());
  expect(upsert).toHaveBeenCalledWith(
    expect.objectContaining({ value: true, expectedUpdatedAt: "version-1" }),
  );
});

it("asks first and then disables the method on the version that is on screen", async () => {
  fireEvent.click(await renderCard(true));
  expect(upsert).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "Hide" }));
  await waitFor(() => expect(upsert).toHaveBeenCalled());
  expect(upsert).toHaveBeenCalledWith(
    expect.objectContaining({ value: false, expectedUpdatedAt: "version-1" }),
  );
});

it("disables the version the question was about, not one that arrived while it was open", async () => {
  fireEvent.click(await renderCard(true));
  const confirm = await screen.findByRole("button", { name: "Hide" });
  rpc.mockResolvedValue(savedAs(true, "version-2"));
  await act(() => client.invalidateQueries());
  fireEvent.click(confirm);
  await waitFor(() => expect(upsert).toHaveBeenCalled());
  expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ expectedUpdatedAt: "version-1" }));
});

it("says that another admin changed it when the version is old", async () => {
  upsert.mockResolvedValue({ data: null, error: { code: "conflict" } });
  fireEvent.click(await renderCard(false));
  await waitFor(() =>
    expect(toastError).toHaveBeenCalledExactlyOnceWith("Could not update the magic-link option", {
      description: ERROR_TEXT.conflict,
    }),
  );
});

it.each([
  ["closes once the method is disabled", { data: null, error: null }, false],
  [
    "stays open when the method is still enabled",
    { data: null, error: { code: "conflict" } },
    true,
  ],
])("the question %s", async (_what, answer, staysOpen) => {
  let finish = (_: object) => {};
  upsert.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  fireEvent.click(await renderCard(true));
  fireEvent.click(await screen.findByRole("button", { name: "Hide" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Processing..." })).toBeDisabled());
  fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
  expect(screen.getByRole("alertdialog")).toBeInTheDocument();

  finish(answer);
  await waitFor(() => expect(upsert).toHaveResolved());
  await waitFor(() => expect(screen.queryByRole("alertdialog") !== null).toBe(staysOpen));
  expect(toastError).not.toHaveBeenCalled();
  if (!staysOpen) return;
  expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.conflict);
  expect(screen.getByRole("button", { name: "Hide" })).toBeEnabled();

  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("switch"));
  await screen.findByRole("alertdialog");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("keeps the switch and the open question when a refresh fails", async () => {
  fireEvent.click(await renderCard(true));
  await screen.findByRole("alertdialog");
  rpc.mockResolvedValue({ data: null, error: { code: "", message: "Failed to fetch" } });
  await act(() => client.invalidateQueries());
  expect(await screen.findByText(/^Could not refresh the sign-in methods/)).toBeInTheDocument();
  expect(screen.getByRole("switch", { hidden: true })).toBeChecked();
  expect(screen.getByRole("alertdialog")).toBeInTheDocument();
});
