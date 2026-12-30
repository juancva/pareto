import type { ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";

const { upsert } = vi.hoisted(() => ({ upsert: vi.fn() }));
vi.mock("@/lib/legal/server-actions", () => ({ upsertLegalPageAction: upsert }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { LegalDraftsProvider } from "@/components/admin/legal-drafts-provider";
import { LegalPageEditor } from "@/components/admin/legal-page-editor";
import { TooltipProvider } from "@/components/ui/tooltip";
import { actionFail, actionOk } from "@/lib/actions/types";
import { sanitizeLegalPageHtml } from "@/lib/sanitize-html";

const STORED = "<h2>Terms</h2>\n\n<p>The first rule.</p>\n<ul><li>One</li></ul>\n";
const SAVED_AT = "2026-05-02T02:00:00Z";

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  window.matchMedia = () => new EventTarget() as MediaQueryList;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
});

beforeEach(() => {
  upsert.mockImplementation(async ({ contentHtml }: { contentHtml: string }) =>
    actionOk({ contentHtml: sanitizeLegalPageHtml(contentHtml), updatedAt: SAVED_AT }),
  );
});

afterEach(() => vi.clearAllMocks());

const editorOnScreen = async () => {
  const text = await screen.findByRole(
    "textbox",
    { name: "Terms of service" },
    { timeout: 10_000 },
  );
  return (text as HTMLElement & { editor: Editor }).editor;
};

async function openPage(initialContent = STORED) {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <LegalDraftsProvider>{children}</LegalDraftsProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
  const page = (
    <LegalPageEditor
      slug="terms"
      initialContent={initialContent}
      updatedAt="2026-05-02T01:00:00Z"
    />
  );
  const { rerender } = render(page, { wrapper });
  return {
    editor: await editorOnScreen(),
    async visitAnotherTab() {
      rerender(<p>The general settings</p>);
      rerender(page);
      return editorOnScreen();
    },
  };
}

const asks = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
const add = (editor: Editor, text: string) =>
  act(() => void editor.commands.insertContentAt(1, text));
const removeFirst = (editor: Editor, length: number) =>
  act(() => void editor.commands.deleteRange({ from: 1, to: 1 + length }));
const pressSave = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));
const isSaved = () =>
  waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());

it.each([
  ["a page with text", STORED],
  ["a page without text", ""],
])("does not ask once the only change is undone, in %s", async (_which, stored) => {
  const { editor } = await openPage(stored);
  add(editor, "x");
  expect(asks()).toBe(true);
  act(() => void editor.commands.undo());
  expect(asks()).toBe(false);
});

it("does not ask once the change is deleted after a visit to another tab", async () => {
  const { editor, visitAnotherTab } = await openPage();
  add(editor, "new");
  const editorAgain = await visitAnotherTab();
  expect(asks()).toBe(true);
  removeFirst(editorAgain, 3);
  expect(asks()).toBe(false);
});

it.each([
  ["a changed text", "B"],
  ["a text without changes", ""],
])("does not ask once what was typed while it saved %s is deleted", async (_which, change) => {
  const saving = Promise.withResolvers<void>();
  const answer = upsert.getMockImplementation()!;
  upsert.mockImplementation(async (edit) => {
    await saving.promise;
    return answer(edit);
  });
  const { editor } = await openPage();
  if (change) add(editor, change);
  pressSave();
  await waitFor(() => expect(upsert).toHaveBeenCalledOnce());
  add(editor, "more");
  await act(async () => saving.resolve());
  await isSaved();
  expect(asks()).toBe(true);
  removeFirst(editor, 4);
  expect(asks()).toBe(false);
});

it("does not ask once a change after a save is undone", async () => {
  const { editor } = await openPage();
  add(editor, "B");
  pressSave();
  await isSaved();
  expect(asks()).toBe(false);
  add(editor, "x");
  expect(asks()).toBe(true);
  removeFirst(editor, 1);
  expect(asks()).toBe(false);
});

it("asks after a save that failed", async () => {
  upsert.mockResolvedValue(actionFail("forbidden"));
  const { editor } = await openPage();
  add(editor, "B");
  pressSave();
  await screen.findByRole("alert");
  await isSaved();
  expect(asks()).toBe(true);
  removeFirst(editor, 1);
  expect(asks()).toBe(false);
});
