/**
 * Unit tests for GeneralTabContent server sync.
 * P1: another admin's rename must reach a pristine field and never overwrite a draft.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockUpsert } = vi.hoisted(() => ({ mockUpsert: vi.fn() }));

vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/actions/app-settings", () => ({ upsertAppSettingAction: mockUpsert }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { GeneralTabContent } from "@/components/admin/settings-tabs/general-tab";

const input = () => screen.getByLabelText("Application name") as HTMLInputElement;
const save = () => screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;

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
    await waitFor(() => expect(input().value).toBe("Initech"));
    expect(save().disabled).toBe(true);

    rerender(<GeneralTabContent initialAppName="Initech" />);
    rerender(<GeneralTabContent initialAppName="Globex" />);
    expect(input().value).toBe("Globex");
  });
});
