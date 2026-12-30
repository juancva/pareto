import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
import { actionFail, actionOk } from "@/lib/actions/types";
import { SignInMethodsCard } from "@/components/admin/settings-tabs/sign-in-methods-card";

beforeEach(() => {
  vi.clearAllMocks();
  upsert.mockImplementation(async ({ value }) => actionOk(savedSetting(value)));
});

const savedSetting = (value: boolean) => ({
  key: "auth_magic_link_enabled",
  value,
  description: null,
  updatedAt: "version-2",
});

let client: QueryClient;

const savedAs = (value: boolean, updated_at: string) => ({
  data: [{ key: "auth_magic_link_enabled", value, description: null, updated_at }],
  error: null,
});

function openCard() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  render(<SignInMethodsCard />, { wrapper });
}

async function renderCard(value: boolean) {
  rpc.mockResolvedValue(savedAs(value, "version-1"));
  openCard();
  return screen.findByRole("switch");
}

it.each([
  ["has no row", { data: [], error: null }, "auth_magic_link_enabled"],
  ["cannot be loaded", { data: null, error: { code: "42501", message: "down" } }, "Could not load"],
])("explains a setting that %s, and offers no switch", async (_when, answer, text) => {
  rpc.mockResolvedValue(answer);
  openCard();
  expect(await screen.findByRole("alert")).toHaveTextContent(text);
  expect(screen.queryByRole("switch")).toBeNull();
});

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

it("shows the saved value, and saves the next one on its version, when it cannot be read again", async () => {
  const methodSwitch = await renderCard(false);
  rpc.mockResolvedValue({ data: null, error: { code: "", message: "Failed to fetch" } });
  fireEvent.click(methodSwitch);
  await waitFor(() => expect(methodSwitch).toBeChecked());
  await waitFor(() => expect(methodSwitch).toBeEnabled());

  fireEvent.click(methodSwitch);
  fireEvent.click(await screen.findByRole("button", { name: "Hide" }));
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
  expect(upsert.mock.lastCall?.[0]).toMatchObject({ expectedUpdatedAt: "version-2" });
});

describe("the question", () => {
  async function answerWhileSaving(answer: object) {
    let finish = (_: object) => {};
    upsert.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    fireEvent.click(await renderCard(true));
    fireEvent.click(await screen.findByRole("button", { name: "Hide" }));
    const processing = await screen.findByRole("button", { name: "Processing..." });
    expect(processing).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    finish(answer);
  }
  const questionCloses = () => waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

  it("closes once the method is disabled", async () => {
    await answerWhileSaving(actionOk(savedSetting(false)));
    await questionCloses();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("closes when another admin changed the method, and the next one is about the new version", async () => {
    const answered = answerWhileSaving(actionFail("conflict"));
    await waitFor(() => expect(upsert).toHaveBeenCalledOnce());
    rpc.mockResolvedValue(savedAs(true, "version-3"));
    await answered;
    await questionCloses();
    expect(toastError).toHaveBeenCalledExactlyOnceWith("Could not update the magic-link option", {
      description: ERROR_TEXT.conflict,
    });

    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(await screen.findByRole("button", { name: "Hide" }));
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
    expect(upsert.mock.lastCall?.[0]).toMatchObject({ expectedUpdatedAt: "version-3" });
  });

  it("stays open for another try when the request fails", async () => {
    await answerWhileSaving(actionFail("network"));
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.network);
    expect(screen.getByRole("button", { name: "Hide" })).toBeEnabled();
    expect(toastError).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("switch"));
    await screen.findByRole("alertdialog");
    expect(screen.queryByRole("alert")).toBeNull();
  });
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
