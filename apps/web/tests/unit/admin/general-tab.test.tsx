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
    ["the server refuses it", () => mockUpsert.mockResolvedValue(actionFail("forbidden"))],
    ["the request never arrives", () => mockUpsert.mockRejectedValue(new Error("Failed to fetch"))],
  ])("says so when %s, and keeps the draft", async (_when, arrange) => {
    arrange();
    render(<GeneralTabContent initialAppName="Acme" />);
    fireEvent.change(input(), { target: { value: "Initech" } });
    fireEvent.click(save());

    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(vi.mocked(toast.error).mock.calls[0][0]).not.toContain("fetch");
    expect(input().value).toBe("Initech");
    expect(toast.success).not.toHaveBeenCalled();
  });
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
