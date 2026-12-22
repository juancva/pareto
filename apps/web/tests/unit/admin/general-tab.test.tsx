import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockUpsert } = vi.hoisted(() => ({ mockUpsert: vi.fn() }));

vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/actions/app-settings", () => ({ upsertAppSettingAction: mockUpsert }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { actionFail } from "@/lib/actions/types";
import { toast } from "@/components/ui/sonner";
import { GeneralTabContent } from "@/components/admin/settings-tabs/general-tab";

const input = () => screen.getByLabelText("Application name") as HTMLInputElement;
const save = () => screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;

describe("GeneralTabContent when the save fails", () => {
  it.each([
    [
      "the server refuses it",
      () => mockUpsert.mockResolvedValue(actionFail("forbidden")),
      "You don't have permission to perform this action.",
    ],
    [
      "the request never arrives",
      () => mockUpsert.mockRejectedValue(new Error("Failed to fetch")),
      "Something went wrong. Please try again.",
    ],
  ])("says so inside the form when %s, and keeps the draft", async (_when, arrange, text) => {
    arrange();
    render(<GeneralTabContent initialAppName="Acme" />);
    fireEvent.change(input(), { target: { value: "Initech" } });
    fireEvent.click(save());

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(input().form).toContainElement(screen.getByRole("alert"));
    expect(toast.error).not.toHaveBeenCalled();
    expect(input().value).toBe("Initech");
    expect(toast.success).not.toHaveBeenCalled();
  });
});

it("drops the message of a failed save once a later one works", async () => {
  mockUpsert.mockResolvedValueOnce(actionFail("forbidden"));
  mockUpsert.mockResolvedValueOnce({ data: null, error: null });
  render(<GeneralTabContent initialAppName="Acme" />);
  fireEvent.change(input(), { target: { value: "Initech" } });
  fireEvent.click(save());
  await screen.findByRole("alert");
  fireEvent.click(await screen.findByRole("button", { name: "Save" }));
  await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
});

describe("GeneralTabContent server sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpsert.mockResolvedValue({ data: null, error: null });
  });

  it("follows a server change while the field is pristine", () => {
    const { rerender } = render(<GeneralTabContent initialAppName="Acme" />);
    rerender(<GeneralTabContent initialAppName="Globex" />);
    expect(input().value).toBe("Globex");
    expect(save().disabled).toBe(true);
  });

  it("keeps a dirty draft when the server value changes", () => {
    const { rerender } = render(<GeneralTabContent initialAppName="Acme" />);
    fireEvent.change(input(), { target: { value: "My draft" } });
    rerender(<GeneralTabContent initialAppName="Globex" />);
    expect(input().value).toBe("My draft");
    expect(save().disabled).toBe(false);
  });

  it("disables Save after saving and follows later server changes", async () => {
    const { rerender } = render(<GeneralTabContent initialAppName="Acme" />);
    fireEvent.change(input(), { target: { value: "  Initech " } });
    fireEvent.click(save());
    await screen.findByRole("button", { name: "Save" });
    expect(input().value).toBe("Initech");
    expect(save().disabled).toBe(true);

    rerender(<GeneralTabContent initialAppName="Initech" />);
    rerender(<GeneralTabContent initialAppName="Globex" />);
    expect(input().value).toBe("Globex");
  });
});
