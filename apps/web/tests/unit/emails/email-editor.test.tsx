import type { MouseEvent } from "react";
import Link from "next/link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";
import { AppError } from "@repo/db/errors";

const { callFunction, rpc } = vi.hoisted(() => ({ callFunction: vi.fn(), rpc: vi.fn() }));
vi.mock("@repo/db/call-function", () => ({ callFunction }));
vi.mock("@repo/db", async (original) => ({ ...(await original()), createClient: () => ({ rpc }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { EmailEditor } from "@/components/admin/emails/email-editor";
import { TooltipProvider } from "@/components/ui/tooltip";
import { validateEmailToSave } from "@/lib/emails/email-templates";
import { reportError } from "@/lib/observability";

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

let versions: ReturnType<typeof storedVersion>[];
let save: () => Promise<unknown>;
let queryClient: QueryClient;
const followLink = vi.fn((event: MouseEvent) => event.preventDefault());

beforeEach(() => {
  versions = [];
  save = async () => ({ data: { version: 1 }, error: null });
  rpc.mockImplementation(async () => ({ data: versions, error: null }));
  callFunction.mockImplementation(async (_name: string, { action }: { action: string }) =>
    action === "save" ? save() : { data: { html: HTML }, error: null },
  );
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => vi.clearAllMocks());

async function openEditor() {
  render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Link href="/admin/users" onClick={followLink}>
          Users
        </Link>
        <EmailEditor emailKey="reset_password" />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  const text = await screen.findByRole(
    "textbox",
    { name: "Text of the email" },
    { timeout: 10_000 },
  );
  return (text as HTMLElement & { editor: Editor }).editor;
}

const type = (field: string, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: field }), { target: { value } });
const subject = () => screen.getByRole("textbox", { name: "Subject" });
const saveButton = () => screen.getByRole("button", { name: "Save" });
const callsTo = (action: string) =>
  callFunction.mock.calls.map(([, body]) => body).filter((body) => body.action === action);

describe("the editor of an email", () => {
  it("keeps the original as it is when only the name changes", async () => {
    await openEditor();
    expect(saveButton()).toBeDisabled();
    type("Template name", "Our reset email");
    fireEvent.click(saveButton());
    await waitFor(() => expect(callsTo("save")).toHaveLength(1));
    const [{ key, name, version, content }] = callsTo("save");
    expect({ key, name, version }).toEqual({
      key: "reset_password",
      name: "Our reset email",
      version: 0,
    });
    expect(validateEmailToSave("reset_password", content)).toEqual({ ok: true, content: null });
  });

  it("takes the untouched text of the real editor for the original", async () => {
    const editor = await openEditor();
    const written = {
      subject: "Reset your password",
      body: editor.getJSON(),
      button_label: "Reset password",
      button_url: null,
    };
    expect(validateEmailToSave("reset_password", written)).toEqual({ ok: true, content: null });
  });

  it("shows the preview of the function in a frame that runs no script", async () => {
    await openEditor();
    const frame = await screen.findByTitle("Preview of the email");
    expect(frame).toHaveAttribute("srcdoc", HTML);
    expect(frame).toHaveAttribute("sandbox", "");
  });

  it("names an unknown variable, asks for no preview of it and does not let it be saved", async () => {
    const editor = await openEditor();
    await screen.findByTitle("Preview of the email");
    const before = callsTo("preview").length;
    act(() => void editor.commands.insertContent("Dear {{first_name}}"));
    expect(await screen.findByText(/\{\{first_name\}\} is not a variable/)).toBeVisible();
    expect(screen.getByText("Fix the errors to update the preview.")).toBeVisible();
    expect(saveButton()).toBeDisabled();
    expect(callsTo("preview")).toHaveLength(before);
  });

  it("asks for the button when it is deleted", async () => {
    const editor = await openEditor();
    act(() => void editor.commands.setContent("<p>No way in</p>", { emitUpdate: true }));
    expect(await screen.findByText(/needs its button/)).toBeVisible();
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
    expect(document.querySelector("#email-subject")).toHaveValue("Mine");
    fireEvent.click(screen.getByRole("button", { name: "Load latest" }));
    await waitFor(() => expect(subject()).toHaveValue("Theirs"));
    expect(screen.getByText(/by Deleted user/)).toBeVisible();

    save = async () => ({ data: { version: 2 }, error: null });
    type("Subject", "Mine again");
    fireEvent.click(saveButton());
    await waitFor(() => expect(callsTo("save").at(-1)?.version).toBe(1));
  });

  it("follows a newer version while nothing is typed, in the text too", async () => {
    const editor = await openEditor();
    versions = [storedVersion(3, "Theirs")];
    await act(() => queryClient.invalidateQueries());
    await waitFor(() => expect(subject()).toHaveValue("Theirs"));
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
    await waitFor(() => expect(subject()).toHaveValue("Mine"));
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
