import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import React from "react";

vi.mock("@/components/rich-text-editor", () => ({
  RichTextEditor: ({
    content,
    onChange,
    placeholder,
  }: {
    content: string;
    onChange: (v: string) => void;
    placeholder?: string;
  }) =>
    React.createElement("textarea", {
      "data-testid": "rich-text",
      value: content,
      placeholder,
      onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value),
    }),
}));

vi.mock("@/components/last-updated-caption", () => ({
  LastUpdatedCaption: () => React.createElement("span", { "data-testid": "caption" }),
}));

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("@/components/ui/sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { AppError } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { LegalPageConflictError } from "@repo/hooks";

beforeEach(() => {
  vi.clearAllMocks();
});

const baseProps = {
  slug: "terms" as const,
  initialContent: "<p>v1</p>",
  updatedAt: "2026-05-02T01:00:00Z",
  updatedByName: "Admin A",
};

describe("LegalPageEditor", () => {
  it("calls onSave exactly once on rapid double-click (savingRef guard)", async () => {
    let resolveSave: ((v: { updatedAt: string }) => void) | null = null;
    const onSave = vi.fn(
      () =>
        new Promise<{ updatedAt: string }>((resolve) => {
          resolveSave = resolve;
        }),
    );

    render(React.createElement(LegalPageEditor, { ...baseProps, onSave }));

    const saveBtn = screen.getByRole("button", { name: /save/i });
    fireEvent.click(saveBtn);
    fireEvent.click(saveBtn);
    fireEvent.click(saveBtn);

    expect(onSave).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSave?.({ updatedAt: "2026-05-02T02:00:00Z" });
    });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
  });

  it("forwards expectedUpdatedAt to onSave matching the loaded timestamp", async () => {
    const onSave = vi.fn().mockResolvedValue({ updatedAt: "2026-05-02T02:00:00Z" });

    render(React.createElement(LegalPageEditor, { ...baseProps, onSave }));

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "terms",
        contentHtml: "<p>v1</p>",
        expectedUpdatedAt: "2026-05-02T01:00:00Z",
      }),
    );
  });

  it("opens the conflict AlertDialog when onSave throws LegalPageConflictError", async () => {
    const conflictErr = new LegalPageConflictError("2026-05-02T03:30:00Z");
    const onSave = vi.fn().mockRejectedValue(conflictErr);

    render(React.createElement(LegalPageEditor, { ...baseProps, onSave }));

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(screen.getByText(/another admin edited this page/i)).toBeInTheDocument(),
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it.each([
    [
      new AppError("unexpected", { reference: "0A1B2C3D" }),
      "Something went wrong. Please try again. Reference: 0A1B2C3D",
    ],
    [new AppError("forbidden"), "You don't have permission to perform this action."],
  ])("says why the save failed and reports it: %s", async (failure, text) => {
    const onSave = vi.fn().mockRejectedValue(failure);

    render(React.createElement(LegalPageEditor, { ...baseProps, onSave }));

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalledExactlyOnceWith(text));
    expect(reportError).toHaveBeenCalledWith(
      failure,
      expect.objectContaining({ source: "legal-page.save", code: failure.code }),
    );
    expect(screen.queryByText(/another admin edited this page/i)).toBeNull();
  });
});
