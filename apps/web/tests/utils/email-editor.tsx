import type { ReactNode } from "react";
import { expect } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Editor } from "@tiptap/react";

import { ConnectionProvider } from "@/components/connection-notice";
import { EmailEditor } from "@/components/admin/emails/email-editor";
import { TooltipProvider } from "@/components/ui/tooltip";
import { type EmailKey, emailTemplate } from "@/lib/emails/email-templates";

interface Surroundings {
  queryClient?: QueryClient;
  beside?: ReactNode;
}

export async function openEmailEditor(
  emailKey: EmailKey = "reset_password",
  {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    beside,
  }: Surroundings = {},
) {
  render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        {beside}
        <ConnectionProvider>
          <EmailEditor emailKey={emailKey} />
        </ConnectionProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("textbox", { name: "Text of the email" }, { timeout: 10_000 });
  await screen.findByRole("textbox", { name: "Subject" });
  if (emailTemplate(emailKey).original.button_label) {
    await screen.findByRole("textbox", { name: "Text of the button" });
  }
  return editorOf("Text of the email");
}

export const editorOf = (name: string) =>
  (screen.getByRole("textbox", { name }) as HTMLElement & { editor: Editor }).editor;

export function type(field: string, value: string) {
  const box = screen.getByRole("textbox", { name: field });
  if (box instanceof HTMLInputElement) return void fireEvent.change(box, { target: { value } });
  const { view } = editorOf(field);
  const { doc, tr } = view.state;
  act(() => view.dispatch(tr.insertText(value, 0, doc.content.size)));
}

export const press = (element: Element, key: string) =>
  act(() => void fireEvent.keyDown(element, { key }));
export const pasteInto = ({ view }: Editor, html: string) =>
  act(() => void view.pasteHTML(html, new Event("paste") as ClipboardEvent));
export const blocksOf = (editor: Editor) =>
  editor.getJSON().content?.map((node) => (node.type === "paragraph" ? "text" : node.type));
export async function openVariables(into: string) {
  await waitFor(() => expect(screen.queryByRole("combobox")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Variables" }));
  await screen.findByText(`It goes into: ${into}.`);
  return screen.getByRole("combobox", { name: "Search variables" });
}
export const saveButton = () => screen.getByRole("button", { name: "Save" });
