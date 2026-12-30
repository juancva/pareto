import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";

const { callFunction, rpc } = vi.hoisted(() => ({ callFunction: vi.fn(), rpc: vi.fn() }));
vi.mock("@repo/db/call-function", () => ({ callFunction }));
vi.mock("@repo/db", async (original) => ({ ...(await original()), createClient: () => ({ rpc }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));

import { EmailEditor } from "@/components/admin/emails/email-editor";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { EmailKey } from "@/lib/emails/email-templates";
import { stubEditorLayout } from "@/tests/utils/stub-editor-layout";

const HTML = "<p>The rendered email</p>";
let html: string;

beforeAll(stubEditorLayout);

beforeEach(() => {
  html = HTML;
  rpc.mockResolvedValue({ data: [], error: null });
  callFunction.mockImplementation(async () => ({ data: { html }, error: null }));
});

afterEach(() => vi.clearAllMocks());

const previewOf = (text: string) => ({ data: { html: `<p>${text}</p>` }, error: null });
const subject = () => screen.getByRole("textbox", { name: "Subject" });

async function openEditor() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (key: EmailKey) => (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <EmailEditor emailKey={key} />
      </TooltipProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(page("reset_password"));
  await screen.findByRole("textbox", { name: "Subject" }, { timeout: 10_000 });
  return { show: (key: EmailKey) => rerender(page(key)) };
}

function writeSubject(text: string) {
  const { view } = (subject() as HTMLElement & { editor: Editor }).editor;
  act(() => view.dispatch(view.state.tr.insertText(text, 0, view.state.doc.content.size)));
}

describe("the frame of the preview", () => {
  it("refreshes the preview in the same frame", async () => {
    await openEditor();
    const frame = await screen.findByTitle<HTMLIFrameElement>("Preview of the email");
    fireEvent.load(frame);

    html = '<body style="color: red"><p>The next email</p></body>';
    writeSubject("Mine");
    await waitFor(() => expect(frame.contentDocument?.body.textContent).toBe("The next email"));
    expect(frame.contentDocument?.body.style.color).toBe("red");
    expect(screen.getByTitle("Preview of the email")).toBe(frame);
  });

  it.each([
    ["answers", (late: PromiseWithResolvers<unknown>) => late.resolve(previewOf("Older"))],
    ["fails", (late: PromiseWithResolvers<unknown>) => late.reject(new Error("late"))],
  ])("keeps the newest email when an older preview %s after it", async (_what, end) => {
    await openEditor();
    const frame = await screen.findByTitle<HTMLIFrameElement>("Preview of the email");
    fireEvent.load(frame);
    const older = Promise.withResolvers<unknown>();
    callFunction.mockImplementation((_name, { content }) =>
      content.subject === "Older" ? older.promise : Promise.resolve(previewOf(content.subject)),
    );
    const asked = () => callFunction.mock.calls.map(([, body]) => body.content.subject);
    writeSubject("Older");
    await waitFor(() => expect(asked()).toContain("Older"));
    writeSubject("Newer");
    await waitFor(() => expect(frame.contentDocument?.body.textContent).toBe("Newer"));
    await act(async () => end(older));
    expect(frame.contentDocument?.body.textContent).toBe("Newer");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("starts the preview of another email in a frame of its own, with no wait for its images", async () => {
    const { show } = await openEditor();
    const frame = await screen.findByTitle<HTMLIFrameElement>("Preview of the email");
    expect(frame.srcdoc).not.toContain("rendered email");
    html = "<p>The welcome</p>";
    show("welcome");
    await waitFor(() => expect(frame).not.toBeInTheDocument());
    const next = await screen.findByTitle<HTMLIFrameElement>("Preview of the email");
    fireEvent.load(next);
    expect(next.contentDocument?.body.textContent).toBe("The welcome");
  });
});

describe("the changes that an admin discards", () => {
  it("asks before it discards the changes, and keeps them on Cancel", async () => {
    await openEditor();
    const original = subject().textContent!;
    const discard = () => fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    writeSubject("Mine");
    discard();
    const question = await screen.findByRole("alertdialog", { name: "Discard your changes?" });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(subject()).toHaveTextContent("Mine");

    discard();
    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(subject()).toHaveTextContent(original);
    expect(screen.queryByText("Not saved yet")).toBeNull();
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveFocus());
  });

  describe("while a save is on its way", () => {
    const discardLink = () => screen.queryByRole("button", { name: "Discard changes" });
    const finishTheSave = async (saving: PromiseWithResolvers<unknown>) => {
      rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "down" } });
      await act(async () => saving.resolve({ data: { version: 1 }, error: null }));
      await waitFor(() => expect(screen.queryByText("Not saved yet")).toBeNull());
    };
    const holdTheSave = () => {
      const saving = Promise.withResolvers<unknown>();
      callFunction.mockImplementation(async (_name, { action }) =>
        action === "save" ? saving.promise : { data: { html }, error: null },
      );
      return saving;
    };

    it("offers no discard of the text that is being saved", async () => {
      const saving = holdTheSave();
      await openEditor();
      writeSubject("Mine");
      expect(discardLink()).toBeEnabled();
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await screen.findByRole("button", { name: "Saving..." });
      expect(discardLink()).toBeDisabled();
      await finishTheSave(saving);
      expect(subject()).toHaveTextContent("Mine");
    });

    it("offers the discard again when the save fails, and takes its error away", async () => {
      const saving = holdTheSave();
      await openEditor();
      const original = subject().textContent!;
      writeSubject("Mine");
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await screen.findByRole("button", { name: "Saving..." });
      await act(async () => saving.reject(new Error("down")));
      expect(await screen.findByRole("alert")).toBeVisible();
      fireEvent.click(discardLink()!);
      fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
      expect(subject()).toHaveTextContent(original);
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("takes away the question before leaving once the changes are saved", async () => {
      const saving = holdTheSave();
      await openEditor();
      writeSubject("Mine");
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      fireEvent.click(screen.getByRole("link", { name: "Welcome" }));
      expect(await screen.findByRole("alertdialog")).toBeVisible();
      await finishTheSave(saving);
      expect(screen.queryByRole("alertdialog")).toBeNull();
      writeSubject("Mine again");
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
  });
});

describe("the emails in a sheet, below the width of the sidebar", () => {
  const openSheet = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Emails" }));
    return screen.findByRole("dialog", { name: "Emails" });
  };
  const followed = vi.fn((event: Event) => event.preventDefault());

  beforeEach(() => document.addEventListener("click", followed));
  afterEach(() => document.removeEventListener("click", followed));

  it("lists the same emails, and closes when one is picked", async () => {
    await openEditor();
    const inSidebar = within(screen.getByRole("navigation", { name: "Emails" }));
    const names = inSidebar.getAllByRole("link").map((link) => link.textContent);
    const sheet = within(await openSheet());
    expect(sheet.getAllByRole("link").map((link) => link.textContent)).toEqual(names);
    expect(sheet.getByRole("link", { name: "Reset password" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    fireEvent.click(sheet.getByRole("link", { name: "Welcome" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("asks over unsaved changes in place of the sheet: Cancel returns to the link, Leave goes", async () => {
    await openEditor();
    writeSubject("Mine");
    const welcome = () =>
      within(screen.getByRole("dialog", { name: "Emails" })).getByRole("link", { name: "Welcome" });
    await openSheet();
    followed.mockClear();
    fireEvent.click(welcome());
    const question = { name: "Leave without saving?" };
    expect(await screen.findByRole("alertdialog", question)).toBeVisible();
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(followed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(welcome()).toHaveFocus();

    fireEvent.click(welcome());
    fireEvent.click(await screen.findByRole("button", { name: "Leave" }));
    const pressed = followed.mock.calls.map(([{ target }]) => (target as Element).textContent);
    expect(pressed).toContain("Welcome");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
