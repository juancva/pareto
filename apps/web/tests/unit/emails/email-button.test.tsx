import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";

const { callFunction, rpc } = vi.hoisted(() => ({ callFunction: vi.fn(), rpc: vi.fn() }));
vi.mock("@repo/db/call-function", () => ({ callFunction }));
vi.mock("@repo/db", async (original) => ({ ...(await original()), createClient: () => ({ rpc }) }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));

import { DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import {
  blocksOf,
  openEmailEditor,
  openVariables,
  pasteInto,
  press,
  saveButton,
  type,
} from "@/tests/utils/email-editor";
import { stubEditorLayout } from "@/tests/utils/stub-editor-layout";

beforeAll(stubEditorLayout);

beforeEach(() => {
  rpc.mockResolvedValue({ data: [], error: null });
  callFunction.mockImplementation(async (_name: string, { action }: { action: string }) => ({
    data: action === "save" ? { version: 1 } : { html: "<p>The rendered email</p>" },
    error: null,
  }));
});

afterEach(() => vi.clearAllMocks());

const savedContent = () =>
  callFunction.mock.calls.map(([, body]) => body).find(({ action }) => action === "save")?.content;

const handle = () => screen.getByRole("button", { name: "Move the button" });

function moveButton(to: "Move up" | "Move down") {
  press(handle(), "Enter");
  fireEvent.click(screen.getByRole("button", { name: to }));
}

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
    const editor = await openEmailEditor();
    act(() => act_(editor));
    expect(blocksOf(editor)?.filter((type) => type === "emailButton")).toHaveLength(1);
    expect(await screen.findByRole("textbox", { name: "Text of the button" })).toHaveTextContent(
      "Reset password",
    );
    act(() => void editor.commands.undo());
    expect(blocksOf(editor)?.filter((type) => type === "emailButton")).toHaveLength(1);
  });

  it.each(["written", "pasted"])("keeps its place when text is %s over it", async (how) => {
    const editor = await openEmailEditor();
    const before = editor.getJSON().content ?? [];
    const index = before.findIndex(({ type }) => type === "emailButton");
    let place = 0;
    editor.state.doc.forEach(({ type }, at) => {
      if (type.name === "emailButton") place = at;
    });
    act(() => void editor.commands.setNodeSelection(place));
    if (how === "pasted") pasteInto(editor, "Hello");
    else {
      const written = { inputType: "insertText", data: "Hello", bubbles: true, cancelable: true };
      const isLeftToTheBrowser = editor.view.dom.dispatchEvent(
        new InputEvent("beforeinput", written),
      );
      expect(isLeftToTheBrowser).toBe(false);
    }
    const after = editor.getJSON().content ?? [];
    expect(after.toSpliced(index + 1, 1)).toEqual(before);
    expect(JSON.stringify(after[index + 1])).toContain("Hello");
  });

  it("goes back with undo right after a move from its menu", async () => {
    const editor = await openEmailEditor();
    const before = blocksOf(editor);
    moveButton("Move up");
    expect(blocksOf(editor)).not.toEqual(before);
    act(() => void fireEvent.keyDown(handle(), { key: "z", metaKey: true }));
    expect(blocksOf(editor)).toEqual(before);
  });

  it("comes back with the text when the deletion is undone", async () => {
    const editor = await openEmailEditor();
    act(() => void editor.chain().selectAll().deleteSelection().run());
    act(() => void editor.commands.undo());
    expect(blocksOf(editor)).toEqual(["text", "emailButton", "text"]);
  });

  it("is one, also when it is pasted again", async () => {
    const editor = await openEmailEditor();
    act(() => void editor.commands.focus("start"));
    pasteInto(editor, "<p>Before</p><div data-email-button></div><p>After</p>");
    expect(blocksOf(editor)?.filter((type) => type === "emailButton")).toHaveLength(1);
    expect(blocksOf(editor)?.at(-2)).toBe("emailButton");
  });

  it("moves from the menu of its handle, which keeps the focus and stops at the ends", async () => {
    const editor = await openEmailEditor();
    moveButton("Move down");
    expect(blocksOf(editor)).toEqual(["text", "text", "emailButton"]);
    await waitFor(() => expect(handle()).toHaveFocus());
    fireEvent.click(handle());
    expect(screen.getByRole("button", { name: "Move down" })).toBeDisabled();
    fireEvent.click(handle());
    for (let step = 0; step < 2; step += 1) {
      moveButton("Move up");
      await waitFor(() => expect(handle()).toHaveFocus());
    }
    expect(blocksOf(editor)).toEqual(["emailButton", "text", "text"]);
    fireEvent.click(handle());
    expect(screen.getByRole("button", { name: "Move up" })).toBeDisabled();
    expect(saveButton()).toBeEnabled();
  });

  it("can be moved right before the page closes", async () => {
    await openEmailEditor();
    moveButton("Move down");
    cleanup();
    await new Promise(requestAnimationFrame);
  });

  it("takes its text in place, and shows its link locked", async () => {
    await openEmailEditor();
    const block = screen.getByRole("group", { name: "Button" });
    expect(block).toHaveTextContent(/The link is locked.*For example: https:\/\//);
    expect(within(block).getAllByRole("textbox")).toHaveLength(1);
    type("Text of the button", "Choose it");
    fireEvent.click(saveButton());
    await waitFor(() => expect(savedContent()?.button_label).toBe("Choose it"));
  });
});

describe("the button that an admin adds", () => {
  const tool = () => screen.getByRole("button", { name: "Button" });
  const link = () => screen.getByRole("button", { name: /^Link of the button:/ });
  const address = () => screen.getByRole("combobox", { name: "Link of the button" });

  function editLink() {
    fireEvent.click(link());
    return address();
  }

  it("of Welcome opens the app, not the public home page", async () => {
    await openEmailEditor("welcome");
    expect(link()).toHaveTextContent(DEFAULT_AUTHENTICATED_ROUTE);
    expect(editLink()).toHaveValue(DEFAULT_AUTHENTICATED_ROUTE);
  });

  it("goes to the page or the address that the admin writes", async () => {
    await openEmailEditor("welcome");
    fireEvent.change(editLink(), { target: { value: "https://good.com@evil.com" } });
    expect(address()).toHaveAccessibleDescription(/Use an address that starts with https/);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(link()).toHaveAccessibleDescription(/Use an address that starts with https/);
    expect(saveButton()).toBeDisabled();
    editLink();
    fireEvent.change(address(), { target: { value: "acc" } });
    press(address(), "ArrowDown");
    press(address(), "Enter");
    expect(address()).toHaveValue("/portal/account");
    fireEvent.click(saveButton());
    await waitFor(() => expect(savedContent()?.button_url).toBe("{{app_url}}/portal/account"));
  });

  it("is removed and added from the toolbar", async () => {
    const editor = await openEmailEditor("welcome");
    expect(tool()).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(tool());
    expect(blocksOf(editor)).toEqual(["text", "text"]);
    expect(tool()).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(saveButton());
    await waitFor(() => expect(savedContent()).toBeDefined());
    const { button_label, button_url } = savedContent();
    expect([button_label, button_url]).toEqual([null, null]);
  });

  it.each([
    ["it is removed", () => fireEvent.click(tool())],
    ["it moves, which draws its text again", () => moveButton("Move down")],
  ])("leaves the variables to the text once %s", async (_what, act_) => {
    const editor = await openEmailEditor("welcome");
    const label = screen.getByRole("textbox", { name: "Text of the button" });
    act(() => label.focus());
    act_();
    await waitFor(() => {
      expect(label).not.toHaveFocus();
      expect(editor.view.dom).toContainElement(document.activeElement as HTMLElement);
    });
    const search = await openVariables("Text");
    fireEvent.change(search, { target: { value: "address" } });
    press(search, "Enter");
    expect(editor.getText()).toContain("{{app_url}}");
  });

  it("comes back with its text and link until the removal is saved, and empty after it", async () => {
    const editor = await openEmailEditor("welcome");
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
    expect(link()).toHaveTextContent("Add a link");
  });

  it("can be removed when it is all the text, and is never two", async () => {
    const editor = await openEmailEditor("welcome");
    act(() => void editor.commands.setContent([{ type: "emailButton" }], { emitUpdate: true }));
    pasteInto(editor, "<p>Hi</p><div data-email-button></div>");
    expect(blocksOf(editor)?.filter((type) => type === "emailButton")).toHaveLength(1);
    act(() => void editor.commands.setContent([{ type: "emailButton" }], { emitUpdate: true }));
    fireEvent.click(tool());
    expect(blocksOf(editor)).toEqual(["text"]);
  });

  it("has no tool in an email with a private link", async () => {
    await openEmailEditor("reset_password");
    expect(screen.queryByRole("button", { name: "Button" })).toBeNull();
    expect(screen.getAllByRole("group", { name: "Button" })).toHaveLength(1);
  });

  it.each([
    ["password_changed", "/forgot-password"],
    ["email_changed", "mailto:{{support_email}}"],
  ] as const)("is already in %s, and can be removed", async (key, address) => {
    const editor = await openEmailEditor(key);
    expect(link()).toHaveTextContent(address);
    expect(link()).not.toHaveAccessibleDescription();
    fireEvent.click(tool());
    expect(blocksOf(editor)).not.toContain("emailButton");
    fireEvent.click(saveButton());
    await waitFor(() => expect(savedContent()?.button_url).toBeNull());
  });
});
