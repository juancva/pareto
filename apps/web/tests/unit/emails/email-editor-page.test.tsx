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

const HTML = "<p>The rendered email</p>";
let html: string;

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
  html = HTML;
  rpc.mockResolvedValue({ data: [], error: null });
  callFunction.mockImplementation(async () => ({ data: { html }, error: null }));
});

afterEach(() => vi.clearAllMocks());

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
  it("refreshes the preview in the same frame, at the place where the reader was", async () => {
    await openEditor();
    const frame = await screen.findByTitle<HTMLIFrameElement>("Preview of the email");
    fireEvent.load(frame);
    const view = frame.contentWindow!;
    const scrollTo = vi.fn();
    Object.assign(view, { scrollTo });
    Object.defineProperties(view, { scrollX: { value: 0 }, scrollY: { value: 320 } });

    html = '<body style="color: red"><p>The next email</p></body>';
    writeSubject("Mine");
    await waitFor(() => expect(frame.contentDocument?.body.textContent).toBe("The next email"));
    expect(frame.contentDocument?.body.style.color).toBe("red");
    expect(screen.getByTitle("Preview of the email")).toBe(frame);
    expect(frame).toHaveAttribute("srcdoc", HTML);
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 320);
  });

  it("starts the preview of another email in a frame of its own", async () => {
    const { show } = await openEditor();
    const frame = await screen.findByTitle("Preview of the email");
    html = "<p>The welcome</p>";
    show("welcome");
    await waitFor(() =>
      expect(screen.getByTitle("Preview of the email")).toHaveAttribute("srcdoc", html),
    );
    expect(frame).not.toBeInTheDocument();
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

  it("asks over unsaved changes: Cancel stays, Leave goes and closes it", async () => {
    await openEditor();
    writeSubject("Mine");
    const welcome = within(await openSheet()).getByRole("link", { name: "Welcome" });
    followed.mockClear();
    fireEvent.click(welcome);
    const question = { name: "Leave without saving?" };
    expect(await screen.findByRole("alertdialog", question)).toBeVisible();
    expect(followed).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(welcome).toBeVisible();

    fireEvent.click(welcome);
    fireEvent.click(await screen.findByRole("button", { name: "Leave" }));
    expect(followed.mock.calls.map(([event]) => event.target)).toContain(welcome);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
