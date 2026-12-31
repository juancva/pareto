import { useRef, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { rpc, upsert } = vi.hoisted(() => ({
  rpc: vi.fn(),
  upsert: vi.fn(),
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
vi.mock("@/lib/legal/server-actions", () => ({ upsertLegalPageAction: upsert }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/rich-text-editor", () => ({
  RichTextEditor: ({
    content,
    onChange,
  }: {
    content: string;
    onChange: (text: string, before: string) => void;
  }) => {
    const before = useRef(content);
    return (
      <textarea
        aria-label="Text"
        defaultValue={content}
        onChange={({ target }) => {
          onChange(target.value, before.current);
          before.current = target.value;
        }}
      />
    );
  },
}));

import { legalKeys } from "@repo/hooks";
import { ERROR_TEXT } from "@repo/db/errors";
import { reportError } from "@/lib/observability";
import { LegalDraftsProvider } from "@/components/admin/legal-drafts-provider";
import { LegalTabContent } from "@/components/admin/settings-tabs/legal-tab";
import { Tabs } from "@/components/ui/tabs";

const page = (contentHtml: string, updatedAt: string) => ({
  slug: "terms",
  title: "Terms of service",
  content_html: contentHtml,
  updated_at: updatedAt,
});

beforeEach(() => vi.clearAllMocks());

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NuqsTestingAdapter>
      <QueryClientProvider client={client}>
        <LegalDraftsProvider>
          <Tabs value="legal">{children}</Tabs>
        </LegalDraftsProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>
  );
  const { rerender } = render(<LegalTabContent />, { wrapper });
  return { client, rerender };
}

async function saveAndConflict(
  reload: { data: unknown; error: unknown },
  loaded = [page("<p>v1</p>", "2026-05-02T01:00:00Z")],
  written = "<p>mine</p>",
) {
  rpc.mockResolvedValue({ data: loaded, error: null });
  upsert.mockImplementation(async () => {
    rpc.mockResolvedValue(reload);
    return { data: null, error: { code: "conflict", message: "Changed." } };
  });
  renderTab();
  fireEvent.change(await screen.findByLabelText("Text"), { target: { value: written } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
}

it("offers the other admin's text after a conflict, without waiting for Realtime", async () => {
  await saveAndConflict({
    data: [page("<p>theirs</p>", "2026-05-02T02:00:00Z")],
    error: null,
  });
  fireEvent.click(await screen.findByRole("button", { name: "Load latest" }));
  await waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue("<p>theirs</p>"));
});

it("keeps the unsaved text and the version it started from when a live update brings another text", async () => {
  rpc.mockResolvedValue({ data: [page("<p>v1</p>", "2026-05-02T01:00:00Z")], error: null });
  upsert.mockResolvedValue({ data: { updatedAt: "2026-05-02T03:00:00Z" }, error: null });
  const { client } = renderTab();
  fireEvent.change(await screen.findByLabelText("Text"), { target: { value: "<p>mine</p>" } });
  const caption = () => screen.getByText(/^Last updated/).textContent;
  const captionBefore = caption();

  rpc.mockResolvedValue({ data: [page("<p>theirs</p>", "2026-05-03T02:00:00Z")], error: null });
  await act(() => client.invalidateQueries({ queryKey: legalKeys.all }));
  await waitFor(() => expect(caption()).not.toBe(captionBefore));

  expect(screen.getByLabelText("Text")).toHaveValue("<p>mine</p>");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(upsert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        contentHtml: "<p>mine</p>",
        expectedUpdatedAt: "2026-05-02T01:00:00Z",
      }),
    ),
  );
});

it("offers the first text of another admin when both opened a page that did not exist", async () => {
  await saveAndConflict({ data: [page("<p>theirs</p>", "2026-05-02T02:00:00Z")], error: null }, []);
  expect(await screen.findByRole("alertdialog")).toHaveTextContent(
    "Another admin edited this page",
  );
  expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ expectedUpdatedAt: null }));

  fireEvent.click(screen.getByRole("button", { name: "Load latest" }));
  await waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue("<p>theirs</p>"));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(upsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ expectedUpdatedAt: "2026-05-02T02:00:00Z" }),
    ),
  );
});

it("does not offer the latest text when it could not be read", async () => {
  await saveAndConflict({ data: null, error: { code: "42501", message: "down" } });
  expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.forbidden);
  expect(screen.queryByRole("button", { name: "Load latest" })).toBeNull();
  expect(screen.getByLabelText("Text")).toHaveValue("<p>mine</p>");
});

it("publishes the first text of a page that did not exist", async () => {
  rpc.mockResolvedValue({ data: [], error: null });
  upsert.mockResolvedValue({ data: { updatedAt: "2026-05-02T01:00:00Z" }, error: null });
  renderTab();
  fireEvent.change(await screen.findByLabelText("Text"), { target: { value: "<p>first</p>" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(upsert).toHaveBeenCalledExactlyOnceWith({
      slug: "terms",
      contentHtml: "<p>first</p>",
      expectedUpdatedAt: null,
    }),
  );
});

it("says what to do when the page is published without text, and reports nothing", async () => {
  rpc.mockResolvedValue({ data: [], error: null });
  upsert.mockResolvedValue({ data: null, error: { code: "legal_page_empty" } });
  renderTab();
  fireEvent.click(await screen.findByRole("button", { name: "Save" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.legal_page_empty);
  expect(reportError).not.toHaveBeenCalled();
});

const mineIsShown = () =>
  waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue("<p>mine</p>"));

it("keeps the unsaved text, and the version it started from, after a visit to the other page", async () => {
  rpc.mockResolvedValue({ data: [page("<p>v1</p>", "2026-05-02T01:00:00Z")], error: null });
  upsert.mockResolvedValue({ data: { updatedAt: "2026-05-02T03:00:00Z" }, error: null });
  const { client } = renderTab();
  fireEvent.change(await screen.findByLabelText("Text"), { target: { value: "<p>mine</p>" } });

  fireEvent.mouseDown(screen.getByRole("tab", { name: "Privacy policy" }));
  await waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue(""));
  rpc.mockResolvedValue({ data: [page("<p>theirs</p>", "2026-05-03T02:00:00Z")], error: null });
  await act(() => client.invalidateQueries({ queryKey: legalKeys.all }));
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Terms of service" }));

  await mineIsShown();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() =>
    expect(upsert).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        contentHtml: "<p>mine</p>",
        expectedUpdatedAt: "2026-05-02T01:00:00Z",
      }),
    ),
  );
});

it("keeps the unsaved text after a visit to another tab of the settings", async () => {
  rpc.mockResolvedValue({ data: [page("<p>v1</p>", "2026-05-02T01:00:00Z")], error: null });
  const { rerender } = renderTab();
  fireEvent.change(await screen.findByLabelText("Text"), { target: { value: "<p>mine</p>" } });

  rerender(<p>The general settings</p>);
  expect(screen.queryByLabelText("Text")).toBeNull();
  rerender(<LegalTabContent />);
  await mineIsShown();
});

it.each([
  ["a changed text", "<p>mine</p>"],
  ["a text without changes", "<p>v1</p>"],
])("keeps the pending save of %s after a visit to the other page", async (_which, sent) => {
  rpc.mockResolvedValue({ data: [page("<p>v1</p>", "2026-05-02T01:00:00Z")], error: null });
  const saving = Promise.withResolvers<unknown>();
  upsert.mockReturnValueOnce(saving.promise).mockReturnValue(new Promise(() => {}));
  renderTab();
  const write = (value: string) =>
    fireEvent.change(screen.getByLabelText("Text"), { target: { value } });
  await screen.findByLabelText("Text");
  if (sent !== "<p>v1</p>") write(sent);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(upsert).toHaveBeenCalledOnce());

  fireEvent.mouseDown(screen.getByRole("tab", { name: "Privacy policy" }));
  await waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue(""));
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Terms of service" }));
  await waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue(sent));
  expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();

  write("<p>later</p>");
  const updatedAt = "2026-05-02T03:00:00Z";
  rpc.mockResolvedValue({ data: [page(sent, updatedAt)], error: null });
  await act(async () => saving.resolve({ data: { contentHtml: sent, updatedAt }, error: null }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  expect(screen.getByLabelText("Text")).toHaveValue("<p>later</p>");

  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
  expect(upsert).toHaveBeenLastCalledWith({
    slug: "terms",
    contentHtml: "<p>later</p>",
    expectedUpdatedAt: updatedAt,
  });
});

it("still says why a save failed when it ends while the other page is open", async () => {
  rpc.mockResolvedValue({ data: [page("<p>v1</p>", "2026-05-02T01:00:00Z")], error: null });
  const saving = Promise.withResolvers<unknown>();
  upsert.mockReturnValue(saving.promise);
  renderTab();
  fireEvent.change(await screen.findByLabelText("Text"), { target: { value: "<p>mine</p>" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(upsert).toHaveBeenCalledOnce());

  fireEvent.mouseDown(screen.getByRole("tab", { name: "Privacy policy" }));
  await act(async () => saving.resolve({ data: null, error: { code: "legal_page_empty" } }));
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Terms of service" }));

  await mineIsShown();
  expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.legal_page_empty);
  expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
});

it("asks about a conflict once, also after a visit to the other page", async () => {
  await saveAndConflict({ data: [page("<p>theirs</p>", "2026-05-02T02:00:00Z")], error: null });
  fireEvent.click(await screen.findByRole("button", { name: "Keep editing" }));

  fireEvent.mouseDown(screen.getByRole("tab", { name: "Privacy policy" }));
  await waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue(""));
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Terms of service" }));

  await mineIsShown();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("says that another admin saved first when the page is saved without edits", async () => {
  await saveAndConflict(
    { data: [page("<p>theirs</p>", "2026-05-02T02:00:00Z")], error: null },
    undefined,
    "<p>v1</p>",
  );
  expect(await screen.findByRole("alertdialog")).toHaveTextContent(
    "Another admin edited this page",
  );
});
