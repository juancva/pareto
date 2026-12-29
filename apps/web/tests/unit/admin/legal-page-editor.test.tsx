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

const { upsert, toastSuccess, toastError } = vi.hoisted(() => ({
  upsert: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("@/components/ui/sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

vi.mock("@/lib/legal/server-actions", () => ({ upsertLegalPageAction: upsert }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { AppError } from "@repo/db/errors";
import { legalKeys, type LegalPage } from "@repo/hooks";
import { actionFail, actionOk } from "@/lib/actions/types";
import { reportError } from "@/lib/observability";
import { LegalDraftsProvider } from "@/components/admin/legal-drafts-provider";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";

function render(editor: React.ReactElement) {
  const queryClient = new QueryClient();
  return renderAlone(editor, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <LegalDraftsProvider>{children}</LegalDraftsProvider>
      </QueryClientProvider>
    ),
  });
}

const savedAt = (updatedAt: string) => actionOk({ updatedAt });

beforeEach(() => {
  vi.resetAllMocks();
});

const baseProps = {
  slug: "terms" as const,
  initialContent: "<p>v1</p>",
  updatedAt: "2026-05-02T01:00:00Z",
};

describe("LegalPageEditor", () => {
  it("names the link after the published page it opens, which is not the draft", () => {
    render(<LegalPageEditor {...baseProps} />);
    expect(screen.getByRole("link")).toHaveAccessibleName(
      "View published page: Terms of service (opens in new tab)",
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", "/legal/terms");
  });

  it("says when the page was last saved, or that it never was", () => {
    const { rerender } = render(<LegalPageEditor {...baseProps} />);
    expect(
      screen.getByText(/^Last updated on (Apr 30|May \d), 2026, \d+:\d\d/),
    ).toBeInTheDocument();
    rerender(<LegalPageEditor {...baseProps} updatedAt={null} />);
    expect(screen.getByText("Not yet saved.")).toBeInTheDocument();
  });

  it("saves once when Save is pressed twice", async () => {
    let finishSave: (saved: ReturnType<typeof savedAt>) => void = () => {};
    upsert.mockReturnValue(new Promise((resolve) => (finishSave = resolve)));
    render(<LegalPageEditor {...baseProps} />);

    const saveButton = screen.getByRole("button", { name: /save/i });
    fireEvent.click(saveButton);
    await waitFor(() => expect(saveButton).toBeDisabled());
    expect(saveButton).toHaveAccessibleName("Saving...");
    fireEvent.click(saveButton);
    await act(async () => finishSave(savedAt("2026-05-02T02:00:00Z")));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("saves against the version that was loaded", async () => {
    upsert.mockResolvedValue(savedAt("2026-05-02T02:00:00Z"));

    render(<LegalPageEditor {...baseProps} />);

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(upsert).toHaveBeenCalled());
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "terms",
        contentHtml: "<p>v1</p>",
        expectedUpdatedAt: "2026-05-02T01:00:00Z",
      }),
    );
  });

  it("asks what to do when another admin saved first", async () => {
    upsert.mockResolvedValue(actionFail("conflict"));

    render(<LegalPageEditor {...baseProps} />);

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(screen.getByText(/another admin edited this page/i)).toBeInTheDocument(),
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it("shows the reference that was reported when the request never arrives", async () => {
    upsert.mockRejectedValue(new Error("Failed to fetch"));
    render(<LegalPageEditor {...baseProps} />);
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    const alert = await screen.findByRole("alert");
    const { reference } = vi.mocked(reportError).mock.lastCall?.[1] as { reference: string };
    expect(alert).toHaveTextContent(`Reference: ${reference}`);
  });

  it.each([
    [
      new AppError("unexpected", { reference: "0A1B2C3D" }),
      "Something went wrong. Please try again. Reference: 0A1B2C3D",
    ],
    [new AppError("forbidden"), "You don't have permission to perform this action."],
  ])("says why the save failed and reports it: %s", async (failure, text) => {
    upsert.mockRejectedValue(failure);

    render(<LegalPageEditor {...baseProps} />);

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
      const { rerender } = render(<LegalPageEditor {...baseProps} />);
      rerender(<LegalPageEditor {...baseProps} {...theirs} />);
      expect(text().value).toBe("<p>theirs</p>");
    });

    it("keeps the edits and saves them against the version they started from", async () => {
      upsert.mockResolvedValue(actionFail("conflict"));
      const { rerender } = render(<LegalPageEditor {...baseProps} />);
      fireEvent.change(text(), { target: { value: "<p>mine</p>" } });
      rerender(<LegalPageEditor {...baseProps} {...theirs} />);
      expect(text().value).toBe("<p>mine</p>");

      clickSave();
      fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));
      clickSave();
      await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
      for (const [saved] of upsert.mock.calls) {
        expect(saved).toMatchObject({
          contentHtml: "<p>mine</p>",
          expectedUpdatedAt: baseProps.updatedAt,
        });
      }
    });

    it("puts their text and version in the editor after Load latest", async () => {
      upsert.mockResolvedValueOnce(actionFail("conflict"));
      const { rerender } = render(<LegalPageEditor {...baseProps} />);
      fireEvent.change(text(), { target: { value: "<p>mine</p>" } });
      clickSave();
      const loadLatest = await screen.findByRole("button", { name: "Load latest" });
      rerender(<LegalPageEditor {...baseProps} {...theirs} />);
      fireEvent.click(loadLatest);
      expect(text().value).toBe("<p>theirs</p>");

      upsert.mockResolvedValue(savedAt("2026-05-02T04:00:00Z"));
      clickSave();
      await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
      expect(upsert.mock.lastCall?.[0]).toMatchObject({
        contentHtml: "<p>theirs</p>",
        expectedUpdatedAt: theirs.updatedAt,
      });
    });
  });

  it("keeps what was typed while the save was running", async () => {
    let finishSave: (saved: ReturnType<typeof savedAt>) => void = () => {};
    upsert.mockReturnValue(new Promise((resolve) => (finishSave = resolve)));
    const { rerender } = render(<LegalPageEditor {...baseProps} />);
    const text = () => screen.getByTestId<HTMLTextAreaElement>("rich-text");
    fireEvent.change(text(), { target: { value: "<p>saved</p>" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    fireEvent.change(text(), { target: { value: "<p>saved and more</p>" } });
    const updatedAt = "2026-05-02T02:00:00Z";
    await act(async () => finishSave(savedAt(updatedAt)));
    rerender(
      <LegalPageEditor {...baseProps} initialContent="<p>saved</p>" updatedAt={updatedAt} />,
    );
    expect(text().value).toBe("<p>saved and more</p>");

    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() =>
      expect(upsert).toHaveBeenLastCalledWith(
        expect.objectContaining({
          contentHtml: "<p>saved and more</p>",
          expectedUpdatedAt: updatedAt,
        }),
      ),
    );
  });

  it("counts a save as done when the admin leaves the editor before it ends", async () => {
    let finishSave: (saved: ReturnType<typeof savedAt>) => void = () => {};
    upsert.mockReturnValue(new Promise((resolve) => (finishSave = resolve)));
    const { rerender } = render(<LegalPageEditor {...baseProps} />);
    fireEvent.change(screen.getByTestId("rich-text"), { target: { value: "<p>mine</p>" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(upsert).toHaveBeenCalled());
    rerender(<p>Another tab</p>);
    await act(async () => finishSave(savedAt("2026-05-02T02:00:00Z")));

    rerender(<LegalPageEditor {...baseProps} initialContent="<p>theirs</p>" />);
    expect(screen.getByTestId("rich-text")).toHaveValue("<p>theirs</p>");
  });

  describe("when another admin saves right after, before this save has answered", () => {
    const mine = "2026-05-02T02:00:00Z";
    const theirs = { initialContent: "<p>theirs</p>", updatedAt: "2026-05-02T03:00:00Z" };
    const text = () => screen.getByTestId<HTMLTextAreaElement>("rich-text");
    const clickSave = () => fireEvent.click(screen.getByRole("button", { name: /save/i }));

    async function saveWhileTheirsArrives(typedMeanwhile?: string) {
      let finishSave: (saved: ReturnType<typeof savedAt>) => void = () => {};
      upsert.mockReturnValueOnce(new Promise((resolve) => (finishSave = resolve)));
      const { rerender } = render(<LegalPageEditor {...baseProps} />);
      fireEvent.change(text(), { target: { value: "<p>mine</p>" } });
      clickSave();
      if (typedMeanwhile) fireEvent.change(text(), { target: { value: typedMeanwhile } });
      rerender(<LegalPageEditor {...baseProps} {...theirs} />);
      await act(async () => finishSave(savedAt(mine)));
      upsert.mockResolvedValue(actionFail("conflict"));
      clickSave();
      await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
      return upsert.mock.lastCall?.[0];
    }

    it("shows their text and saves against their version", async () => {
      expect(await saveWhileTheirsArrives()).toMatchObject({
        contentHtml: theirs.initialContent,
        expectedUpdatedAt: theirs.updatedAt,
      });
      expect(text().value).toBe(theirs.initialContent);
    });

    it("keeps what was typed meanwhile, against the version this save wrote", async () => {
      const typed = "<p>mine and more</p>";
      expect(await saveWhileTheirsArrives(typed)).toMatchObject({
        contentHtml: typed,
        expectedUpdatedAt: mine,
      });
      expect(text().value).toBe(typed);
    });
  });

  it("does not go back to the older text while the saved page is still on its way", async () => {
    upsert.mockResolvedValue(savedAt("2026-05-02T02:00:00Z"));
    const { rerender } = render(<LegalPageEditor {...baseProps} />);
    const text = () => screen.getByTestId<HTMLTextAreaElement>("rich-text");
    fireEvent.change(text(), { target: { value: "<p>mine</p>" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
    rerender(<LegalPageEditor {...baseProps} />);
    expect(text().value).toBe("<p>mine</p>");
  });

  describe("when the pages cannot be read again after the save", () => {
    const mine = "<p>mine</p>";
    const published = (contentHtml: string): LegalPage => ({
      slug: "terms",
      title: "Terms of service",
      contentHtml,
      updatedAt: "2026-06-02T12:00:00Z",
    });
    const text = () => screen.getByTestId<HTMLTextAreaElement>("rich-text");
    const type = (value: string) => fireEvent.change(text(), { target: { value } });
    const clickSave = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

    function CachedEditor({ before }: { before: LegalPage[] }) {
      const { data } = useQuery<LegalPage[]>({
        queryKey: legalKeys.all,
        queryFn: () => Promise.reject(new AppError("network")),
        initialData: before,
        staleTime: Infinity,
        retry: false,
      });
      const page = data?.[0];
      return (
        <LegalPageEditor
          slug="terms"
          initialContent={page?.contentHtml ?? ""}
          updatedAt={page?.updatedAt ?? null}
        />
      );
    }
    const before = [{ ...published("<p>v1</p>"), updatedAt: baseProps.updatedAt }];

    it.each([
      ["a new version", before],
      ["the first one", []],
    ])("shows the page that was published, and its date, for %s", async (_which, cached) => {
      upsert.mockResolvedValue(actionOk(published("<p>clean</p>")));
      render(<CachedEditor before={cached} />);
      type(mine);
      clickSave();
      await waitFor(() => expect(text()).toHaveValue("<p>clean</p>"));
      expect(screen.getByText(/^Last updated on Jun \d, 2026/)).toBeInTheDocument();

      clickSave();
      await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
      expect(upsert.mock.lastCall?.[0]).toMatchObject({
        contentHtml: "<p>clean</p>",
        expectedUpdatedAt: published("").updatedAt,
      });
    });

    it("leaves the editor alone when the page was published as it was typed", async () => {
      upsert.mockResolvedValue(actionOk(published(mine)));
      render(<CachedEditor before={before} />);
      type(mine);
      const editor = text();
      clickSave();
      expect(await screen.findByText(/^Last updated on Jun/)).toBeInTheDocument();
      expect(text()).toBe(editor);
    });

    it("leaves the editor alone when the person typed during the save", async () => {
      const saving = Promise.withResolvers<unknown>();
      upsert.mockReturnValue(saving.promise);
      render(<CachedEditor before={before} />);
      type(mine);
      const editor = text();
      clickSave();
      type("<p>mine and more</p>");
      await act(async () => saving.resolve(actionOk(published("<p>clean</p>"))));
      expect(await screen.findByText(/^Last updated on Jun/)).toBeInTheDocument();
      expect(text()).toBe(editor);
      expect(text()).toHaveValue("<p>mine and more</p>");
    });

    it("shows the published page of a save without edits, and saves it again", async () => {
      upsert.mockResolvedValue(actionOk(published("<p>clean</p>")));
      render(<CachedEditor before={before} />);
      clickSave();
      await waitFor(() => expect(text()).toHaveValue("<p>clean</p>"));
      await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
      clickSave();
      await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
      expect(upsert.mock.lastCall?.[0]).toMatchObject({ contentHtml: "<p>clean</p>" });
    });
  });
});
