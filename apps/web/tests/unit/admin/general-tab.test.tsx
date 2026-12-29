import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { upsert, rpc, toastError, refresh } = vi.hoisted(() => ({
  upsert: vi.fn(),
  rpc: vi.fn(),
  toastError: vi.fn(),
  refresh: vi.fn(),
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
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/lib/settings/server-actions", () => ({ updateAppSettingAction: upsert }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: toastError } }));

import { reportError } from "@/lib/observability";
import { actionFail, actionOk } from "@/lib/actions/types";
import { toast } from "@/components/ui/sonner";
import { appSettingsKeys } from "@repo/hooks";
import { GeneralTabContent } from "@/components/admin/settings-tabs/general-tab";

let server: { value: string; updated_at: string };
let client: QueryClient;

const input = () => screen.getByLabelText<HTMLInputElement>("Application name");
const save = () => screen.getByRole("button", { name: "Save" });

function renderWithClient() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<GeneralTabContent />, { wrapper });
}

async function renderTab() {
  const tab = renderWithClient();
  await waitFor(() => expect(input()).toBeEnabled());
  return tab;
}

async function anotherAdminSaves(value: string, updatedAt: string) {
  server = { value, updated_at: updatedAt };
  await act(() => client.invalidateQueries({ queryKey: appSettingsKeys.all }));
}

beforeEach(() => {
  vi.clearAllMocks();
  server = { value: "Acme", updated_at: "version-1" };
  rpc.mockImplementation(async () => ({
    data: [{ key: "app_name", description: null, ...server }],
    error: null,
  }));
  upsert.mockImplementation(async ({ key, value }) =>
    actionOk({ key, value, description: null, updatedAt: "version-2" }),
  );
});

describe("GeneralTabContent", () => {
  it("follows a server change while the field is pristine", async () => {
    await renderTab();
    expect(input()).toHaveAttribute("aria-required", "true");
    await anotherAdminSaves("Globex", "version-2");
    await waitFor(() => expect(input().value).toBe("Globex"));
    expect(save()).toBeDisabled();
  });

  it("sends the version that the edit started from, not the newest one", async () => {
    await renderTab();
    fireEvent.change(input(), { target: { value: "My draft" } });
    await anotherAdminSaves("Globex", "version-2");
    fireEvent.change(input(), { target: { value: "My draft 2" } });
    expect(input().value).toBe("My draft 2");
    fireEvent.click(save());

    await waitFor(() => expect(upsert).toHaveBeenCalled());
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ value: "My draft 2", expectedUpdatedAt: "version-1" }),
    );
  });

  it("explains a setting without a row, and offers no save", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    renderWithClient();
    expect(await screen.findByRole("alert")).toHaveTextContent("app_name");
    expect(screen.queryByLabelText("Application name")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says so when the settings cannot be loaded, instead of a field that never opens", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "down" } });
    renderWithClient();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load");
    expect(screen.queryByLabelText("Application name")).toBeNull();
  });

  it("keeps the draft and warns when a refresh fails", async () => {
    await renderTab();
    fireEvent.change(input(), { target: { value: "My draft" } });
    rpc.mockResolvedValue({ data: null, error: { code: "", message: "Failed to fetch" } });
    await act(() => client.invalidateQueries());
    expect(await screen.findByText(/^Could not refresh the application name/)).toBeVisible();
    expect(input()).toHaveValue("My draft");
    expect(save()).toBeEnabled();
  });

  it("stops refusing the name once the saved one is typed again", async () => {
    await renderTab();
    const savedName = input().value;
    fireEvent.change(input(), { target: { value: " " } });
    fireEvent.click(save());
    expect(input()).toHaveAttribute("aria-invalid", "true");

    fireEvent.change(input(), { target: { value: savedName } });
    expect(input()).not.toHaveAttribute("aria-invalid", "true");
  });

  it("shows the reference that was reported when the request never arrives", async () => {
    upsert.mockRejectedValue(new Error("Failed to fetch"));
    await renderTab();
    fireEvent.change(input(), { target: { value: "Initech" } });
    fireEvent.click(save());

    const alert = await screen.findByRole("alert");
    const { reference } = vi.mocked(reportError).mock.lastCall?.[1] as { reference: string };
    expect(alert).toHaveTextContent(`Reference: ${reference}`);
  });

  it.each([
    [
      "the server refuses it",
      () => upsert.mockResolvedValue(actionFail("forbidden")),
      "You don't have permission to perform this action.",
    ],
    [
      "the request never arrives",
      () => upsert.mockRejectedValue(new Error("Failed to fetch")),
      "Something went wrong. Please try again.",
    ],
  ])("says so inside the form when %s, and keeps the draft", async (_when, arrange, text) => {
    arrange();
    await renderTab();
    fireEvent.change(input(), { target: { value: "Initech" } });
    fireEvent.click(save());

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(input().form).toContainElement(screen.getByRole("alert"));
    expect(toastError).not.toHaveBeenCalled();
    expect(input().value).toBe("Initech");
  });

  it("drops the message of a failed save once a later one works", async () => {
    upsert.mockResolvedValueOnce(actionFail("forbidden"));
    await renderTab();
    fireEvent.change(input(), { target: { value: "Initech" } });
    fireEvent.click(save());
    await screen.findByRole("alert");
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it.each([
    ["   ", "Name is required"],
    ["a".repeat(101), "Name must be 100 characters or fewer"],
  ])("explains the invalid name '%s' on the field, and focuses it", async (name, problem) => {
    await renderTab();
    fireEvent.change(input(), { target: { value: name } });
    fireEvent.click(save());
    expect(await screen.findByText(problem)).toBeVisible();
    expect(input()).toHaveFocus();
    expect(input()).toBeInvalid();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("writes nothing when only spaces were added around the saved name", async () => {
    await renderTab();
    fireEvent.change(input(), { target: { value: " Acme " } });
    fireEvent.click(save());
    await waitFor(() => expect(input()).toHaveValue("Acme"));
    expect(save()).toBeDisabled();
    expect(upsert).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("keeps the focus on the name while it saves", async () => {
    upsert.mockReturnValue(new Promise(() => {}));
    await renderTab();
    input().focus();
    fireEvent.change(input(), { target: { value: "Initech" } });
    fireEvent.click(save());
    expect(await screen.findByRole("button", { name: "Saving..." })).toBeDisabled();
    expect(input()).toHaveFocus();
    expect(input()).toHaveAttribute("readonly");
  });

  describe("when another admin saved first", () => {
    async function saveAndConflict() {
      upsert.mockImplementationOnce(async () => {
        server = { value: "Globex", updated_at: "version-2" };
        return { data: null, error: { code: "conflict", message: "Changed." } };
      });
      await renderTab();
      fireEvent.change(input(), { target: { value: "My draft" } });
      fireEvent.click(save());
      await screen.findByRole("alertdialog");
      expect(refresh).not.toHaveBeenCalled();
    }

    it("keeps the draft and its version when the admin keeps editing", async () => {
      await saveAndConflict();
      fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
      expect(input().value).toBe("My draft");

      fireEvent.click(save());
      await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
      expect(upsert.mock.lastCall?.[0]).toMatchObject({ expectedUpdatedAt: "version-1" });
    });

    it("loads the other name, and the next save works without a reload", async () => {
      await saveAndConflict();
      fireEvent.click(screen.getByRole("button", { name: "Load latest" }));
      expect(input().value).toBe("Globex");

      fireEvent.change(input(), { target: { value: "Hooli" } });
      fireEvent.click(save());
      await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
      expect(upsert.mock.lastCall?.[0]).toMatchObject({
        value: "Hooli",
        expectedUpdatedAt: "version-2",
      });
    });

    it("does not offer the latest name when it could not be read", async () => {
      upsert.mockImplementationOnce(async () => {
        rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "down" } });
        return { data: null, error: { code: "conflict", message: "Changed." } };
      });
      await renderTab();
      fireEvent.change(input(), { target: { value: "My draft" } });
      fireEvent.click(save());
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "You don't have permission to perform this action.",
      );
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(input().value).toBe("My draft");
    });
  });

  it("disables Save after saving and starts the next edit from the saved version", async () => {
    await renderTab();
    upsert.mockImplementationOnce(async () => {
      server = { value: "Initech", updated_at: "version-2" };
      return actionOk({
        key: "app_name",
        value: "Initech",
        description: null,
        updatedAt: "version-2",
      });
    });
    fireEvent.change(input(), { target: { value: "  Initech " } });
    fireEvent.click(save());
    await waitFor(() => expect(input().value).toBe("Initech"));
    await waitFor(() => expect(input()).toBeEnabled());
    expect(save()).toBeDisabled();

    fireEvent.change(input(), { target: { value: "Hooli" } });
    fireEvent.click(save());
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
    expect(upsert.mock.lastCall?.[0]).toMatchObject({ expectedUpdatedAt: "version-2" });
  });

  it("keeps the saved name and its version when the settings cannot be read again", async () => {
    await renderTab();
    rpc.mockResolvedValue({ data: null, error: { code: "", message: "Failed to fetch" } });
    fireEvent.change(input(), { target: { value: "Initech" } });
    fireEvent.click(save());
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(input()).toHaveValue("Initech");

    fireEvent.change(input(), { target: { value: "Hooli" } });
    fireEvent.click(save());
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
    expect(upsert.mock.lastCall?.[0]).toMatchObject({ expectedUpdatedAt: "version-2" });
  });
});
