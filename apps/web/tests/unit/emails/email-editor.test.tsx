import type { MouseEvent } from "react";
import Link from "next/link";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";
import { AppError } from "@repo/db/errors";

const { callFunction, rpc, env } = vi.hoisted(() => ({
  callFunction: vi.fn(),
  rpc: vi.fn(),
  env: { NEXT_PUBLIC_SITE_URL: "" },
}));
vi.mock("@repo/db/call-function", () => ({ callFunction }));
vi.mock("@repo/db", async (original) => ({ ...(await original()), createClient: () => ({ rpc }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { EmailEditor } from "@/components/admin/emails/email-editor";
import { toast } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { type EmailKey, emailsInUse, emailTemplate } from "@/lib/emails/email-templates";
import { reportError } from "@/lib/observability";
import { stubEditorLayout } from "@/tests/utils/stub-editor-layout";
import { EMAIL_CATALOG } from "../../../../../supabase/functions/_shared/emails/catalog";

const SITE_URL = "https://app.example.com";
const HTML = "<p>The rendered email</p>";

const storedVersion = (version: number, subject: string) => ({
  template_key: "reset_password",
  version,
  name: "Reset",
  subject,
  body: { type: "doc", content: [{ type: "emailButton" }] },
  button_label: "Choose",
  button_url: null,
  published_at: "2026-12-30T10:00:00Z",
  published_by_name: null,
});

const REORDERED_BODY = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ text: "Hello", type: "text", marks: [{ type: "bold" }] }],
    },
    { type: "emailButton" },
  ],
};

let versions: ReturnType<typeof storedVersion>[];
let save: () => Promise<unknown>;
let queryClient: QueryClient;
const followLink = vi.fn((event: MouseEvent) => event.preventDefault());

beforeAll(stubEditorLayout);

beforeEach(() => {
  env.NEXT_PUBLIC_SITE_URL = SITE_URL;
  versions = [];
  save = async () => ({ data: { version: 1 }, error: null });
  rpc.mockImplementation(async () => ({ data: versions, error: null }));
  callFunction.mockImplementation(async (_name: string, { action }: { action: string }) =>
    action === "save" ? save() : { data: { html: HTML }, error: null },
  );
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => vi.clearAllMocks());

async function openEditor(emailKey: EmailKey = "reset_password") {
  render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Link href="/admin/users" onClick={followLink}>
          Users
        </Link>
        <EmailEditor emailKey={emailKey} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  const text = await screen.findByRole(
    "textbox",
    { name: "Text of the email" },
    { timeout: 10_000 },
  );
  await screen.findByRole("textbox", { name: "Subject" });
  if (emailTemplate(emailKey).original.button_label) {
    await screen.findByRole("textbox", { name: "Text of the button" });
  }
  return (text as HTMLElement & { editor: Editor }).editor;
}

const editorOf = (name: string) =>
  (screen.getByRole("textbox", { name }) as HTMLElement & { editor: Editor }).editor;

function type(field: string, value: string) {
  const box = screen.getByRole("textbox", { name: field });
  if (box instanceof HTMLInputElement) return void fireEvent.change(box, { target: { value } });
  const { view } = editorOf(field);
  const { doc, tr } = view.state;
  act(() => view.dispatch(tr.insertText(value, 0, doc.content.size)));
}

const press = (element: Element, key: string) =>
  act(() => void fireEvent.keyDown(element, { key }));
const pasteInto = ({ view }: Editor, html: string) =>
  act(() => void view.pasteHTML(html, new Event("paste") as ClipboardEvent));
const blocksOf = (editor: Editor) =>
  editor.getJSON().content?.map((node) => (node.type === "paragraph" ? "text" : node.type));
const chipsOf = (editor: Editor) =>
  [...editor.view.dom.querySelectorAll("[data-variable]")].map((chip) => chip.textContent);
const subject = () => screen.getByRole("textbox", { name: "Subject" });
const saveButton = () => screen.getByRole("button", { name: "Save" });
const callsTo = (action: string) =>
  callFunction.mock.calls.map(([, body]) => body).filter((body) => body.action === action);

describe("the editor of an email", () => {
  it.each(emailsInUse([]).map(({ key }) => key))(
    "saves the original of %s, subject and button included, when the texts went through the editor",
    async (key) => {
      const editor = await openEditor(key);
      expect(saveButton()).toBeDisabled();
      const { original } = emailTemplate(key);
      type("Template name", "Our own name");
      type("Subject", original.subject);
      if (original.button_label) type("Text of the button", original.button_label);
      act(() => void editor.commands.insertContentAt(1, "x"));
      act(() => void editor.commands.undo());
      fireEvent.click(saveButton());
      await waitFor(() => expect(callsTo("save")).toHaveLength(1));
      expect(callsTo("save")).toEqual([
        { action: "save", key, name: "Our own name", version: 0, content: original },
      ]);
    },
  );

  it.each([
    [" ", "Write a name."],
    ["x".repeat(81), "Use 80 characters or fewer."],
  ])("refuses the name %j", async (name, problem) => {
    await openEditor();
    type("Template name", name);
    expect(screen.getByText(problem)).toBeVisible();
    expect(saveButton()).toBeDisabled();
  });

  it("lists every email of the catalog, by category, with its own page", async () => {
    await openEditor("welcome");
    const list = screen.getByRole("navigation", { name: "Emails" });
    const links = within(list).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual(
      Object.entries(EMAIL_CATALOG).map(([key, { name }]) => [name, `/admin/emails/${key}`]),
    );
    expect(within(list).getByRole("link", { name: "Welcome" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("shows the preview of the function in a frame that runs no script", async () => {
    await openEditor();
    const frame = await screen.findByTitle<HTMLIFrameElement>("Preview of the email");
    fireEvent.load(frame);
    expect(frame.contentDocument?.body.innerHTML).toBe(HTML);
    expect(frame).toHaveAttribute("sandbox", "allow-same-origin");
  });

  it("shows the email as wide as on a desktop, or on a phone when that is chosen", async () => {
    await openEditor();
    const frame = await screen.findByTitle("Preview of the email");
    expect(frame).toHaveStyle({ width: "600px" });
    expect(screen.getByRole("button", { name: "Desktop" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Mobile" }));
    expect(frame).toHaveStyle({ width: "375px" });
    expect(screen.getByRole("button", { name: "Desktop" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("names an unknown variable, asks for no preview of it and does not let it be saved", async () => {
    const editor = await openEditor();
    await screen.findByTitle("Preview of the email");
    vi.useFakeTimers();
    try {
      const before = callsTo("preview").length;
      act(() => void editor.commands.insertContent("Dear {{first_name}}"));
      expect(screen.getByText(/\{\{first_name\}\} is not a variable/)).toBeVisible();
      expect(screen.getByText("Fix the errors to update the preview.")).toBeVisible();
      expect(saveButton()).toBeDisabled();
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(callsTo("preview")).toHaveLength(before);
      type("Text of the email", "Dear {{app_name}}");
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(callsTo("preview")).toHaveLength(before + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("names an unknown variable of the subject and of the button", async () => {
    await openEditor();
    type("Subject", "For {{first_name}}");
    type("Text of the button", "Go {{organization}}");
    expect(await screen.findByText(/\{\{first_name\}\} is not a variable/)).toBeVisible();
    expect(await screen.findByText(/\{\{organization\}\} is not a variable/)).toBeVisible();
    expect(subject()).toHaveAttribute("aria-invalid", "true");
    expect(subject()).toHaveAccessibleDescription(/first_name/);
    expect(saveButton()).toBeDisabled();
  });

  it.each([
    ["https://a.example", true],
    ["https://a-longer-name.example.com", false],
  ])("measures the filled subject with the address of the site %s", async (siteUrl, fits) => {
    env.NEXT_PUBLIC_SITE_URL = siteUrl;
    await openEditor();
    type("Subject", `{{app_url}} ${"x".repeat(35)}`);
    expect(screen.queryByText(/Use 60 characters or fewer/) === null).toBe(fits);
    expect(saveButton().hasAttribute("disabled")).toBe(!fits);
  });

  it("says that the preview failed, reports it, and tries again", async () => {
    callFunction.mockRejectedValueOnce(new AppError("unexpected"));
    await openEditor();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(reportError).toHaveBeenCalledOnce();
    expect(await screen.findByTitle("Preview of the email")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("keeps the typed text when another admin saved, and offers their version", async () => {
    await openEditor();
    type("Subject", "Mine");
    save = async () => {
      versions = [storedVersion(1, "Theirs")];
      throw new AppError("conflict");
    };
    fireEvent.click(saveButton());
    const dialog = await screen.findByRole("alertdialog", {
      name: "Another admin edited this email",
    });
    expect(dialog).toBeVisible();
    expect(document.querySelector("[aria-label=Subject]")).toHaveTextContent("Mine");
    fireEvent.click(screen.getByRole("button", { name: "Load latest" }));
    await waitFor(() => expect(subject()).toHaveTextContent("Theirs"));
    expect(screen.getByText(/by Deleted user/)).toBeVisible();

    save = async () => ({ data: { version: 2 }, error: null });
    type("Subject", "Mine again");
    fireEvent.click(saveButton());
    await waitFor(() => expect(callsTo("save").at(-1)?.version).toBe(1));
  });

  it("keeps what is typed while a save is on its way, also the text it had before", async () => {
    await openEditor();
    const original = subject().textContent!;
    const saving = Promise.withResolvers<unknown>();
    save = () => saving.promise;
    type("Subject", "Mine");
    fireEvent.click(saveButton());
    expect(await screen.findByRole("button", { name: "Saving..." })).toBeDisabled();
    type("Subject", original);
    versions = [storedVersion(1, "Mine")];
    saving.resolve({ data: { version: 1 }, error: null });
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(subject()).toHaveTextContent(original);
    expect(screen.getByText("Not saved yet")).toBeVisible();
    fireEvent.click(saveButton());
    await waitFor(() => expect(callsTo("save")).toHaveLength(2));
    expect(callsTo("save")[1]).toMatchObject({ version: 1, content: { subject: original } });
  });

  it("continues from the saved text when reading it again fails", async () => {
    await openEditor();
    type("Subject", "Mine");
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "down" } });
    fireEvent.click(saveButton());
    await screen.findByRole("button", { name: "Try again" });
    expect(subject()).toHaveTextContent("Mine");
    expect(screen.queryByText("Not saved yet")).toBeNull();
    type("Subject", "Mine again");
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    fireEvent.click(await screen.findByRole("button", { name: "Discard" }));
    expect(subject()).toHaveTextContent(/^Mine$/);
    type("Subject", "Mine again");
    fireEvent.click(saveButton());
    await waitFor(() => expect(callsTo("save").at(-1)?.version).toBe(1));
  });

  it("knows an undone change, also in a text whose keys the database reordered", async () => {
    const stored = { ...storedVersion(1, "Saved"), body: REORDERED_BODY };
    versions = [stored];
    const editor = await openEditor();
    const { doc } = editor.state;
    act(() => void editor.commands.insertContentAt(1, "x"));
    expect(screen.getByText("Not saved yet")).toBeVisible();
    act(() => void editor.commands.undo());
    expect(editor.state.doc.eq(doc)).toBe(true);
    expect(screen.queryByText("Not saved yet")).toBeNull();
    expect(saveButton()).toBeDisabled();
  });

  it("keeps the caret when the text comes back with its keys reordered", async () => {
    const stored = (version: number, words: string) => ({
      ...storedVersion(version, words),
      body: structuredClone(REORDERED_BODY),
    });
    versions = [stored(1, "Saved")];
    const editor = await openEditor();
    act(() => void editor.commands.insertContentAt(1, "x"));
    act(() => void editor.commands.undo());
    act(() => void editor.commands.setTextSelection(3));
    versions = [stored(2, "Theirs")];
    await act(() => queryClient.invalidateQueries());
    await waitFor(() => expect(subject()).toHaveTextContent("Theirs"));
    expect(editor.state.selection.from).toBe(3);
  });

  it("follows a newer version while nothing is typed, in the text too", async () => {
    const editor = await openEditor();
    versions = [storedVersion(3, "Theirs")];
    await act(() => queryClient.invalidateQueries());
    await waitFor(() => expect(subject()).toHaveTextContent("Theirs"));
    expect(editor.getJSON().content).toEqual([{ type: "emailButton" }]);
    expect(saveButton()).toBeDisabled();
  });

  it("asks before a link leaves unsaved changes", async () => {
    await openEditor();
    const leave = () => fireEvent.click(screen.getByText("Users"));
    type("Subject", "Mine");
    leave();
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(followLink).not.toHaveBeenCalled();
    leave();
    fireEvent.click(await screen.findByRole("button", { name: "Leave" }));
    expect(followLink).toHaveBeenCalledOnce();
  });

  it("opens no question for a linked word of the text", async () => {
    const editor = await openEditor();
    pasteInto(editor, '<p><a href="{{app_url}}/login">our page</a></p>');
    expect(screen.getByText("Not saved yet")).toBeVisible();
    fireEvent.click(screen.getByText("our page"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it.each([
    ["presses", (page: HTMLElement) => fireEvent.pointerDown(page)],
    ["types", (page: HTMLElement) => fireEvent.keyDown(page, { key: "a" })],
  ])("asks again when the page is still there and the person %s", async (_what, act_) => {
    await openEditor();
    type("Subject", "Mine");
    fireEvent.click(screen.getByText("Users"));
    fireEvent.click(await screen.findByRole("button", { name: "Leave" }));
    expect(followLink).toHaveBeenCalledOnce();
    act_(document.body);
    fireEvent.click(screen.getByText("Users"));
    expect(await screen.findByRole("alertdialog", { name: "Leave without saving?" })).toBeVisible();
    expect(followLink).toHaveBeenCalledOnce();
  });

  it("asks before the tab closes only while there are unsaved changes", async () => {
    const isStopped = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    await openEditor();
    expect(isStopped()).toBe(false);
    type("Subject", "Mine");
    expect(isStopped()).toBe(true);
    save = async () => {
      versions = [storedVersion(1, "Mine")];
      return { data: { version: 1 }, error: null };
    };
    fireEvent.click(saveButton());
    await waitFor(() => expect(isStopped()).toBe(false));
    await waitFor(() => expect(subject()).toHaveTextContent("Mine"));
  });

  it("says that a saved text with an error is not in use, until a valid one is", async () => {
    versions = [storedVersion(1, "Hello {{old_variable}}")];
    await openEditor();
    expect(screen.getByText("Not in use: has an error")).toBeVisible();
    versions = [storedVersion(2, "Hello")];
    await act(() => queryClient.invalidateQueries());
    await waitFor(() => expect(screen.queryByText("Not in use: has an error")).toBeNull());
  });

  it("offers to try again when the emails cannot be read", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "down" } });
    render(
      <QueryClientProvider client={queryClient}>
        <EmailEditor emailKey="reset_password" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Could not load the email")).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});

describe("the variables of an email", () => {
  it("shows a written variable as a chip, in the text, the subject and the button", async () => {
    const editor = await openEditor();
    expect(chipsOf(editor)).toEqual(["{{expires_in}}"]);
    type("Subject", "For {{app_name}}");
    type("Text of the button", "Open {{app_name}} or {{unknown}}");
    expect(chipsOf(editorOf("Subject"))).toEqual(["{{app_name}}"]);
    expect(chipsOf(editorOf("Text of the button"))).toEqual(["{{app_name}}"]);
  });

  it("recognizes a variable that is pasted or copied from the text itself", async () => {
    const editor = await openEditor();
    act(() => void editor.commands.selectAll());
    const { dom } = editor.view.serializeForClipboard(editor.state.selection.content());
    act(() => void editor.commands.clearContent(true));
    pasteInto(editor, dom.innerHTML);
    expect(chipsOf(editor)).toEqual(["{{expires_in}}"]);
    expect(editor.getText()).toContain("This link expires in {{expires_in}}");
  });

  it.each(["Subject", "Text of the button", "Text of the email"])(
    "completes a variable typed with { in: %s",
    async (field) => {
      await openEditor();
      const { view } = editorOf(field);
      act(() => view.dispatch(view.state.tr.insertText("{")));
      const list = await screen.findByRole("listbox", { name: "Variables" });
      expect(within(list).getAllByRole("option")).toHaveLength(3);
      const active = () => document.getElementById(view.dom.getAttribute("aria-activedescendant")!);
      expect(active()).toHaveTextContent("App name");
      press(view.dom, "ArrowDown");
      expect(active()).toHaveTextContent("App address");
      press(view.dom, "Enter");
      expect(view.state.doc.textContent).toContain("{{app_url}}");
      expect(view.state.doc.textContent).not.toContain("{{{");
      await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
      expect(view.dom).not.toHaveAttribute("aria-activedescendant");
    },
  );

  it("finds a variable by its readable name while it is typed, and closes with Escape", async () => {
    await openEditor();
    const { view } = editorOf("Subject");
    act(() => view.dispatch(view.state.tr.insertText("{{time un")));
    const list = await screen.findByRole("listbox", { name: "Variables" });
    expect(within(list).getAllByRole("option")).toHaveLength(1);
    press(view.dom, "Escape");
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    expect(view.dom).toHaveTextContent("{{time un");
  });

  it("does not open the list inside a variable that is complete", async () => {
    await openEditor();
    type("Subject", "{{app_name}}");
    act(() => void editorOf("Subject").commands.setTextSelection(6));
    await act(async () => {});
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("puts a variable from the sidebar where the person was writing", async () => {
    const editor = await openEditor();
    const search = screen.getByRole("combobox", { name: "Search variables" });
    expect(screen.getByText("It goes into: Text.")).toBeVisible();
    fireEvent.change(search, { target: { value: "address" } });
    press(search, "Enter");
    expect(editor.getText()).toMatch(/\{\{app_url\}\}$/);
    await waitFor(() => expect(editor.view.dom).toHaveFocus());

    act(() => subject().focus());
    await screen.findByText("It goes into: Subject.");
    fireEvent.click(search);
    fireEvent.click(await screen.findByRole("option", { name: /App name/ }));
    expect(subject()).toHaveTextContent("{{app_name}}");
    await waitFor(() => expect(subject()).toHaveFocus());
  });

  const blocksAsText = (editor: Editor) =>
    editor.state.doc.content.content.map((block) => block.textContent || block.type.name);

  it.each<[string, (editor: Editor) => void]>([
    ["nobody wrote yet", () => {}],
    ["the button is selected", (editor) => editor.chain().focus("end").run()],
  ])("goes below a button that ends the text, when %s", async (_when, prepare) => {
    versions = [
      {
        ...storedVersion(1, "Welcome"),
        template_key: "welcome",
        body: { type: "doc", content: [{ type: "emailButton" }] },
        button_url: "{{app_url}}/" as never,
      },
    ];
    const editor = await openEditor("welcome");
    act(() => prepare(editor));
    const search = screen.getByRole("combobox", { name: "Search variables" });
    for (const _pick of [1, 2]) {
      fireEvent.change(search, { target: { value: "address" } });
      press(search, "Enter");
    }
    expect(blocksAsText(editor)).toEqual(["emailButton", "{{app_url}}{{app_url}}"]);
  });

  it("opens the variables from a button when the sidebar is closed", async () => {
    await openEditor();
    fireEvent.click(screen.getByRole("button", { name: "Variables and emails" }));
    expect(screen.queryByRole("navigation", { name: "Emails" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Variables" }));
    const search = await screen.findByRole("combobox", { name: "Search variables" });
    fireEvent.change(search, { target: { value: "nothing" } });
    expect(screen.getByText("No variable like that.")).toBeVisible();
  });
});

describe("the button of an email", () => {
  const remove: Record<string, (editor: Editor) => void> = {
    "select all and delete": (editor) => editor.chain().selectAll().deleteSelection().run(),
    "a key on the selected button": (editor) => {
      let place = 0;
      editor.state.doc.forEach(({ type }, at) => {
        if (type.name === "emailButton") place = at;
      });
      editor.commands.setNodeSelection(place);
      fireEvent.keyDown(editor.view.dom, { key: "Backspace" });
    },
    "select all and write": (editor) =>
      editor.view.dispatch(
        editor.chain().selectAll().run() ? editor.state.tr.insertText("x") : editor.state.tr,
      ),
    cut: (editor) => {
      editor.commands.selectAll();
      fireEvent.cut(editor.view.dom, { clipboardData: { setData: vi.fn(), clearData: vi.fn() } });
    },
    "new content": (editor) => editor.commands.setContent("<p>No way in</p>"),
  };

  it.each(Object.entries(remove))("stays after %s", async (_how, act_) => {
    const editor = await openEditor();
    act(() => act_(editor));
    expect(blocksOf(editor)?.filter((type) => type === "emailButton")).toHaveLength(1);
    expect(await screen.findByRole("textbox", { name: "Text of the button" })).toHaveTextContent(
      "Reset password",
    );
    act(() => void editor.commands.undo());
    expect(blocksOf(editor)?.filter((type) => type === "emailButton")).toHaveLength(1);
  });

  it("comes back with the text when the deletion is undone", async () => {
    const editor = await openEditor();
    act(() => void editor.chain().selectAll().deleteSelection().run());
    act(() => void editor.commands.undo());
    expect(blocksOf(editor)).toEqual(["text", "emailButton", "text"]);
  });

  it("is one, also when it is pasted again", async () => {
    const editor = await openEditor();
    act(() => void editor.commands.focus("start"));
    pasteInto(editor, "<p>Before</p><div data-email-button></div><p>After</p>");
    expect(blocksOf(editor)?.filter((type) => type === "emailButton")).toHaveLength(1);
    expect(blocksOf(editor)?.at(-2)).toBe("emailButton");
  });

  it("moves with its arrows, which keep the focus and stop at the ends", async () => {
    const editor = await openEditor();
    const arrow = (name: string) => screen.getByRole("button", { name });
    fireEvent.click(arrow("Move the button down"));
    expect(blocksOf(editor)).toEqual(["text", "text", "emailButton"]);
    await waitFor(() => expect(arrow("Move the button down")).toHaveFocus());
    expect(arrow("Move the button down")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(arrow("Move the button down"));
    for (let step = 0; step < 3; step += 1) {
      fireEvent.click(arrow("Move the button up"));
      await waitFor(() => expect(arrow("Move the button up")).toHaveFocus());
    }
    expect(blocksOf(editor)).toEqual(["emailButton", "text", "text"]);
    expect(saveButton()).toBeEnabled();
  });

  it("can be moved right before the page closes", async () => {
    await openEditor();
    fireEvent.click(screen.getByRole("button", { name: "Move the button down" }));
    cleanup();
    await new Promise(requestAnimationFrame);
  });

  it("takes its text in place, and shows its link locked", async () => {
    await openEditor();
    const block = screen.getByRole("group", { name: "Button" });
    expect(block).toHaveTextContent(/The link is locked.*For example: https:\/\//);
    expect(within(block).getAllByRole("textbox")).toHaveLength(1);
    type("Text of the button", "Choose it");
    fireEvent.click(saveButton());
    await waitFor(() => expect(callsTo("save")[0]?.content.button_label).toBe("Choose it"));
  });
});

describe("the code of an email", () => {
  it.each(["confirm_email", "verification_code"] as const)(
    "stays in %s when the text is deleted, and is one",
    async (key) => {
      const editor = await openEditor(key);
      const codes = () => blocksOf(editor)?.filter((type) => type === "emailCode");
      expect(screen.getByRole("group", { name: "Code" })).toHaveTextContent(/cannot be changed/);
      act(() => void editor.chain().selectAll().deleteSelection().run());
      expect(codes()).toHaveLength(1);
      pasteInto(editor, "<p>Before</p><div data-email-code></div><div data-email-button></div>");
      expect(codes()).toHaveLength(1);
      expect(blocksOf(editor)).not.toContain("emailButton");
      expect(screen.queryByRole("button", { name: "Button" })).toBeNull();
    },
  );
});

describe("the button that an admin adds", () => {
  const tool = () => screen.getByRole("button", { name: "Button" });
  const address = () => screen.getByRole("combobox", { name: "Link of the button" });

  it("of Welcome opens the app, not the public home page", async () => {
    await openEditor("welcome");
    expect(address()).toHaveValue(DEFAULT_AUTHENTICATED_ROUTE);
  });

  it("goes to the page or the address that the admin writes", async () => {
    await openEditor("welcome");
    fireEvent.change(address(), { target: { value: "https://good.com@evil.com" } });
    expect(address()).toHaveAccessibleDescription(/Use an address that starts with https/);
    expect(saveButton()).toBeDisabled();
    fireEvent.change(address(), { target: { value: "acc" } });
    press(address(), "ArrowDown");
    press(address(), "Enter");
    expect(address()).toHaveValue("/portal/account");
    fireEvent.click(saveButton());
    await waitFor(() =>
      expect(callsTo("save")[0]?.content.button_url).toBe("{{app_url}}/portal/account"),
    );
  });

  it("is removed and added from the toolbar", async () => {
    const editor = await openEditor("welcome");
    expect(tool()).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(tool());
    expect(blocksOf(editor)).toEqual(["text", "text"]);
    expect(tool()).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(saveButton());
    await waitFor(() => expect(callsTo("save")).toHaveLength(1));
    const { button_label, button_url } = callsTo("save")[0].content;
    expect([button_label, button_url]).toEqual([null, null]);
  });

  it("leaves the variables to the text once it is removed", async () => {
    const editor = await openEditor("welcome");
    act(() => screen.getByRole("textbox", { name: "Text of the button" }).focus());
    await screen.findByText("It goes into: Text of the button.");
    fireEvent.click(tool());
    expect(await screen.findByText("It goes into: Text.")).toBeVisible();
    const search = screen.getByRole("combobox", { name: "Search variables" });
    fireEvent.change(search, { target: { value: "address" } });
    press(search, "Enter");
    expect(editor.getText()).toContain("{{app_url}}");
  });

  it("comes back with its text and link until the removal is saved, and empty after it", async () => {
    const editor = await openEditor("welcome");
    const label = () => screen.findByRole("textbox", { name: "Text of the button" });
    fireEvent.click(tool());
    act(() => void editor.commands.setTextSelection(1));
    fireEvent.click(tool());
    expect(blocksOf(editor)).toEqual(["text", "emailButton", "text"]);
    expect(await label()).toHaveTextContent("Go to dashboard");

    fireEvent.click(tool());
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.queryByText("Not saved yet")).toBeNull());
    fireEvent.click(tool());
    expect(await label()).toHaveTextContent(/^$/);
    expect(address()).toHaveValue("");
  });

  it("can be removed when it is all the text, and is never two", async () => {
    const editor = await openEditor("welcome");
    act(() => void editor.commands.setContent([{ type: "emailButton" }], { emitUpdate: true }));
    pasteInto(editor, "<p>Hi</p><div data-email-button></div>");
    expect(blocksOf(editor)?.filter((type) => type === "emailButton")).toHaveLength(1);
    act(() => void editor.commands.setContent([{ type: "emailButton" }], { emitUpdate: true }));
    fireEvent.click(tool());
    expect(blocksOf(editor)).toEqual(["text"]);
  });

  it("has no tool in an email with a private link", async () => {
    await openEditor("reset_password");
    expect(screen.queryByRole("button", { name: "Button" })).toBeNull();
    expect(screen.getAllByRole("group", { name: "Button" })).toHaveLength(1);
  });

  it.each([
    ["password_changed", "/forgot-password"],
    ["email_changed", "mailto:{{support_email}}"],
  ] as const)("is already in %s, and can be removed", async (key, link) => {
    const editor = await openEditor(key);
    expect(address()).toHaveValue(link);
    expect(address()).toBeValid();
    fireEvent.click(tool());
    expect(blocksOf(editor)).not.toContain("emailButton");
    fireEvent.click(saveButton());
    await waitFor(() => expect(callsTo("save")[0]?.content.button_url).toBeNull());
  });
});

describe("the text that people write", () => {
  it("is offered in the text of the email, and not in its subject", async () => {
    await openEditor("organization_invitation");
    const search = screen.getByRole("combobox", { name: "Search variables" });
    fireEvent.click(search);
    expect(await screen.findByRole("option", { name: /Organization name/ })).toBeVisible();
    act(() => subject().focus());
    await screen.findByText("It goes into: Subject.");
    fireEvent.click(search);
    expect(await screen.findByRole("option", { name: /App name/ })).toBeVisible();
    expect(screen.queryByRole("option", { name: /Organization name/ })).toBeNull();
    type("Subject", "Join {{organization_name}}");
    expect(await screen.findByText(/\{\{organization_name\}\} is written by people/)).toBeVisible();
    expect(saveButton()).toBeDisabled();
  });
});

describe("the text that people write, in a link or a button", () => {
  it("is refused under a link, with its name", async () => {
    const editor = await openEditor("organization_invitation");
    pasteInto(editor, '<p><a href="https://example.com">{{organization_name}}</a></p>');
    expect(
      await screen.findByText(/\{\{organization_name\}\} is written by people.*not in a link/),
    ).toBeVisible();
    expect(saveButton()).toBeDisabled();
  });

  it("is refused in the button, and not offered there", async () => {
    await openEditor("organization_invitation");
    act(() => screen.getByRole("textbox", { name: "Text of the button" }).focus());
    await screen.findByText("It goes into: Text of the button.");
    fireEvent.click(screen.getByRole("combobox", { name: "Search variables" }));
    expect(await screen.findByRole("option", { name: /App name/ })).toBeVisible();
    expect(screen.queryByRole("option", { name: /Organization name/ })).toBeNull();
    type("Text of the button", "Join {{organization_name}}");
    expect(
      await screen.findByText(/\{\{organization_name\}\} is written by people.*not in the button/),
    ).toBeVisible();
    expect(saveButton()).toBeDisabled();
  });
});

describe("the links and images of an email", () => {
  async function openLinkBox() {
    const editor = await openEditor();
    act(() => void editor.commands.setTextSelection({ from: 1, to: 3 }));
    fireEvent.click(screen.getByRole("button", { name: "Link" }));
    return { editor, link: await screen.findByRole("combobox", { name: "Link" }) };
  }
  const linksOf = (editor: Editor) =>
    [...editor.view.dom.querySelectorAll("a")].map((link) => link.getAttribute("href"));

  it("links to a page of the app picked by its name", async () => {
    const { editor, link } = await openLinkBox();
    fireEvent.change(link, { target: { value: "log" } });
    press(link, "ArrowDown");
    press(link, "Enter");
    expect(link).toHaveValue("/login");
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(linksOf(editor)).toEqual(["{{app_url}}/login"]);
    expect(screen.queryByText(/Change the link/)).toBeNull();
    expect(saveButton()).toBeEnabled();
  });

  it.each([
    ["https://example.com/a", "https://example.com/a"],
    ["/help", "{{app_url}}/help"],
  ])("takes %s written by hand", async (written, saved) => {
    const { editor, link } = await openLinkBox();
    fireEvent.change(link, { target: { value: written } });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(linksOf(editor)).toEqual([saved]);
  });

  it("writes readable words for a support link without a text, and the email can be saved", async () => {
    const editor = await openEditor();
    act(() => void editor.commands.setTextSelection(1));
    fireEvent.click(screen.getByRole("button", { name: "Link" }));
    const link = await screen.findByRole("combobox", { name: "Link" });
    fireEvent.change(link, { target: { value: "mailto:{{support_email}}" } });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(linksOf(editor)).toEqual(["mailto:{{support_email}}"]);
    expect(editor.view.dom.querySelector("a")).toHaveTextContent("Contact support");
    expect(screen.queryByText(/is not a variable/)).toBeNull();
    expect(saveButton()).toBeEnabled();
  });

  it.each(["//evil.com", ""])("refuses %j next to the field", async (written) => {
    const { editor, link } = await openLinkBox();
    fireEvent.change(link, { target: { value: written } });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(link).toHaveAccessibleDescription(/Use an address that starts with https/);
    expect(link).toBeInvalid();
    expect(linksOf(editor)).toEqual([]);
  });

  it.each(["{{app_url}}/login", "/login"])(
    "saves the pasted link %s as a page of the app",
    async (href) => {
      const editor = await openEditor();
      pasteInto(editor, `<p><a href="${href}">our page</a></p>`);
      expect(linksOf(editor)).toEqual([href]);
      fireEvent.click(saveButton());
      await waitFor(() => expect(callsTo("save")).toHaveLength(1));
      expect(JSON.stringify(callsTo("save")[0].content.body)).toContain(
        '"href":"{{app_url}}/login"',
      );
    },
  );

  it("names a pasted link that it refuses", async () => {
    const editor = await openEditor();
    pasteInto(editor, '<p><a href="http://example.com">old guide</a></p>');
    expect(await screen.findByText(/Change the link of “old guide”/)).toBeVisible();
    expect(saveButton()).toBeDisabled();
  });

  it("makes no link of a typed address that it would refuse", async () => {
    const editor = await openEditor();
    for (const text of ["help@example.com ", "http://example.com "]) {
      for (const character of text) {
        act(() => editor.view.dispatch(editor.state.tr.insertText(character)));
      }
    }
    expect(linksOf(editor)).toEqual([]);
  });

  it("offers the tools of a text without the image tool, on one line", async () => {
    await openEditor();
    const frame = document.querySelector<HTMLElement>("[data-slot=rich-text-editor]")!;
    const names = within(frame.firstElementChild as HTMLElement)
      .getAllByRole("button")
      .map((tool) => tool.getAttribute("aria-label"));
    expect(names).toEqual([
      "Text styles",
      "Bold",
      "Italic",
      "Underline",
      "More formatting",
      "Lists",
      "Blockquote",
      "Link",
    ]);
  });

  it.each<[string, Partial<DataTransfer>]>([
    [
      "a page",
      { getData: () => '<p>Hi <img src="https://example.com/a.png"></p>', files: [] as never },
    ],
    [
      "a file",
      { getData: () => "", files: [new File(["x"], "a.png", { type: "image/png" })] as never },
    ],
  ])("refuses an image pasted from %s, and says so", async (_from, clipboardData) => {
    const editor = await openEditor();
    act(() => void fireEvent.paste(editor.view.dom, { clipboardData }));
    expect(JSON.stringify(editor.getJSON())).not.toContain("image");
    expect(toast.error).toHaveBeenCalledWith(
      "Images are not allowed in emails.",
      expect.anything(),
    );
  });
});
