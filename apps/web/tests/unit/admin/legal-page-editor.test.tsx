import { describe, it, expect, vi, beforeEach } from "vitest";
import { render as renderAlone, screen, fireEvent, waitFor, act } from "@testing-library/react";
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
      defaultValue: content,
      placeholder,
      onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value),
    }),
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
import { LegalDraftsProvider } from "@/components/admin/legal-drafts-provider";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";

const render = (editor: React.ReactElement) =>
  renderAlone(editor, { wrapper: LegalDraftsProvider });

beforeEach(() => {
  vi.clearAllMocks();
});

const baseProps = {
  slug: "terms" as const,
  initialContent: "<p>v1</p>",
  updatedAt: "2026-05-02T01:00:00Z",
};

describe("LegalPageEditor", () => {
  it("names the link after the published page it opens, which is not the draft", () => {
    render(<LegalPageEditor {...baseProps} onSave={vi.fn()} />);
    expect(screen.getByRole("link")).toHaveAccessibleName(
      "View published page: Terms of service (opens in new tab)",
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", "/legal/terms");
  });

  it("says when the page was last saved, or that it never was", () => {
    const { rerender } = render(<LegalPageEditor {...baseProps} onSave={vi.fn()} />);
    expect(
      screen.getByText(/^Last updated on (Apr 30|May \d), 2026, \d+:\d\d/),
    ).toBeInTheDocument();
    rerender(<LegalPageEditor {...baseProps} updatedAt={null} onSave={vi.fn()} />);
    expect(screen.getByText("Not yet saved.")).toBeInTheDocument();
  });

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

  it("opens the conflict AlertDialog when onSave throws a conflict", async () => {
    const conflictErr = new AppError("conflict");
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

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(toastError).not.toHaveBeenCalled();
    expect(reportError).toHaveBeenCalledWith(
      failure,
      expect.objectContaining({ source: "legal-page.save", code: failure.code }),
    );
    expect(screen.queryByText(/another admin edited this page/i)).toBeNull();
  });

  describe("when another admin saves the same page", () => {
    const theirs = { initialContent: "<p>theirs</p>", updatedAt: "2026-05-02T03:30:00Z" };
    const text = () => screen.getByTestId<HTMLTextAreaElement>("rich-text");
    const clickSave = () => fireEvent.click(screen.getByRole("button", { name: /save/i }));

    it("shows their text while there are no edits here", () => {
      const onSave = vi.fn();
      const { rerender } = render(<LegalPageEditor {...baseProps} onSave={onSave} />);
      rerender(<LegalPageEditor {...baseProps} {...theirs} onSave={onSave} />);
      expect(text().value).toBe("<p>theirs</p>");
    });

    it("keeps the edits and saves them against the version they started from", async () => {
      const onSave = vi.fn().mockRejectedValue(new AppError("conflict"));
      const { rerender } = render(<LegalPageEditor {...baseProps} onSave={onSave} />);
      fireEvent.change(text(), { target: { value: "<p>mine</p>" } });
      rerender(<LegalPageEditor {...baseProps} {...theirs} onSave={onSave} />);
      expect(text().value).toBe("<p>mine</p>");

      clickSave();
      fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
      clickSave();
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
      for (const [saved] of onSave.mock.calls) {
        expect(saved).toMatchObject({
          contentHtml: "<p>mine</p>",
          expectedUpdatedAt: baseProps.updatedAt,
        });
      }
    });

    it("puts their text and version in the editor after Load latest", async () => {
      const onSave = vi.fn().mockRejectedValueOnce(new AppError("conflict"));
      const { rerender } = render(<LegalPageEditor {...baseProps} onSave={onSave} />);
      fireEvent.change(text(), { target: { value: "<p>mine</p>" } });
      clickSave();
      const loadLatest = await screen.findByRole("button", { name: "Load latest" });
      rerender(<LegalPageEditor {...baseProps} {...theirs} onSave={onSave} />);
      fireEvent.click(loadLatest);
      expect(text().value).toBe("<p>theirs</p>");

      onSave.mockResolvedValue({ updatedAt: "2026-05-02T04:00:00Z" });
      clickSave();
      await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
      expect(onSave.mock.lastCall?.[0]).toMatchObject({
        contentHtml: "<p>theirs</p>",
        expectedUpdatedAt: theirs.updatedAt,
      });
    });
  });

  it("keeps what was typed while the save was running", async () => {
    let finishSave: (saved: { updatedAt: string }) => void = () => {};
    const onSave = vi.fn(
      () => new Promise<{ updatedAt: string }>((resolve) => (finishSave = resolve)),
    );
    const { rerender } = render(<LegalPageEditor {...baseProps} onSave={onSave} />);
    const text = () => screen.getByTestId<HTMLTextAreaElement>("rich-text");
    fireEvent.change(text(), { target: { value: "<p>saved</p>" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    fireEvent.change(text(), { target: { value: "<p>saved and more</p>" } });
    const updatedAt = "2026-05-02T02:00:00Z";
    await act(async () => finishSave({ updatedAt }));
    rerender(
      <LegalPageEditor
        {...baseProps}
        initialContent="<p>saved</p>"
        updatedAt={updatedAt}
        onSave={onSave}
      />,
    );
    expect(text().value).toBe("<p>saved and more</p>");

    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        contentHtml: "<p>saved and more</p>",
        expectedUpdatedAt: updatedAt,
      }),
    );
  });
});
