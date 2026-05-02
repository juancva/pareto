/**
 * Unit tests for LegalPageEditor component.
 * P1 — covers Wave 2D protections: double-submit guard (S13) and the
 * concurrent-modification AlertDialog flow (C5).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import React from "react";

// RichTextEditor is heavy and pulls Tiptap; stub it with a textarea.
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

// LastUpdatedCaption renders relative-time which we don't care about here.
vi.mock("@/components/last-updated-caption", () => ({
  LastUpdatedCaption: () => React.createElement("span", { "data-testid": "caption" }),
}));

// Toast: stub success/error so we can assert behavior.
const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("@/components/ui/sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { LegalPageConflictError } from "@blueprint/hooks";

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

    // Resolve so the test cleans up cleanly.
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

  it("does NOT open the AlertDialog for non-conflict errors (shows toast instead)", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("network down"));

    render(React.createElement(LegalPageEditor, { ...baseProps, onSave }));

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(screen.queryByText(/another admin edited this page/i)).toBeNull();
  });
});
