import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";

import { RichTextEditor } from "@/components/rich-text-editor";
import { TooltipProvider } from "@/components/ui/tooltip";
import { sanitizeLegalPageHtml } from "@/lib/sanitize-html";
import { stubEditorLayout } from "@/tests/utils/stub-editor-layout";

const EVERY_FORMAT = `
  <h1>One</h1><h2>Two</h2><h3>Three</h3><h4>Four</h4><h5>Five</h5><h6>Six</h6>
  <p>Text<br><strong>bold</strong> <em>italic</em> <u>under</u>
    <s>struck</s> <code>inline</code> <span style="color: red">red</span>
    <a href="https://example.com" target="_blank">site</a>
    <a href="mailto:legal@example.com">mail</a> <a href="tel:5550100">phone</a></p>
  <ul><li><p>bullet</p></li></ul>
  <ol start="4" type="a"><li><p>number</p></li></ol>
  <blockquote><p>quote</p></blockquote>
  <pre><code>block</code></pre>
  <hr>
  <img src="https://example.com/a.png">
  <table><tbody><tr><td>cell</td></tr></tbody></table>
`;

const ANDROID = "Mozilla/5.0 (Linux; Android 15)";
const FORMATTING_ATTRIBUTES = ["href", "src", "style", "start", "type"];

function formatsIn(root: ParentNode): string[] {
  return [...root.querySelectorAll("*")]
    .filter((element) => !element.closest(".ProseMirror-widget, .ProseMirror-trailingBreak"))
    .map((element) =>
      [
        element.tagName.toLowerCase(),
        ...FORMATTING_ATTRIBUTES.filter((name) => element.hasAttribute(name)).map(
          (name) => `${name}=${element.getAttribute(name)}`,
        ),
      ].join(" "),
    );
}

function parse(html: string): DocumentFragment {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content;
}

afterEach(() => vi.restoreAllMocks());

async function renderEditor(content: string) {
  const onChange = vi.fn<(html: string) => void>();
  render(
    <TooltipProvider>
      <RichTextEditor
        label="Terms of Service"
        content={content}
        onChange={onChange}
        placeholder=""
      />
    </TooltipProvider>,
  );
  const textbox = await screen.findByRole(
    "textbox",
    { name: "Terms of Service" },
    { timeout: 10_000 },
  );
  const savedHtml = () => sanitizeLegalPageHtml(onChange.mock.lastCall?.[0] ?? "");
  return { textbox, savedHtml };
}

function openMenu(name: string) {
  fireEvent.keyDown(screen.getByRole("button", { name }), { key: "Enter" });
  return within(screen.getByRole("menu"));
}

beforeAll(() => {
  stubEditorLayout();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("RichTextEditor", () => {
  it("keeps the shortcut for bold from the rest of the app, but not the ones it does not use", async () => {
    const { textbox } = await renderEditor("<p>Text</p>");
    const heardByTheApp = vi.fn();
    window.addEventListener("keydown", heardByTheApp);
    fireEvent.keyDown(textbox, { key: "b", ctrlKey: true });
    fireEvent.keyDown(screen.getByRole("button", { name: "Lists" }), { key: "b", metaKey: true });
    expect(heardByTheApp).not.toHaveBeenCalled();
    fireEvent.keyDown(textbox, { key: "Escape" });
    expect(heardByTheApp).toHaveBeenCalledOnce();
    window.removeEventListener("keydown", heardByTheApp);
  });

  it("shows every format that saving keeps, and no other", async () => {
    const { textbox } = await renderEditor(EVERY_FORMAT);
    expect(formatsIn(textbox)).toEqual(formatsIn(parse(sanitizeLegalPageHtml(textbox.innerHTML))));
    expect(textbox).toHaveTextContent("struck");
    const kept = formatsIn(parse(sanitizeLegalPageHtml(EVERY_FORMAT)));
    expect(new Set(formatsIn(textbox))).toEqual(new Set([...kept, "p"].filter((f) => f !== "a")));
  });

  it("returns to the text after a choice in a menu, also when the text got the focus first", async () => {
    const { textbox } = await renderEditor("<p>Text</p>");
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((focusTheText) => {
      focusTheText(0);
      return 0;
    });
    const focusOnTrigger = vi.fn();
    screen.getByRole("button", { name: "Lists" }).addEventListener("focus", focusOnTrigger);
    fireEvent.click(openMenu("Lists").getByRole("menuitem", { name: "Numbered list" }));
    await waitFor(() => expect(focusOnTrigger).toHaveBeenCalled());
    await waitFor(() => expect(textbox).toHaveFocus());
  });

  it("stays on the toolbar when a menu closes without a choice", async () => {
    await renderEditor("<p>Text</p>");
    openMenu("Lists");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Lists" })).toHaveFocus());
    await act(() => new Promise(requestAnimationFrame));
    expect(screen.getByRole("button", { name: "Lists" })).toHaveFocus();
  });

  it("makes text bold before the first tap on it on Android", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const { textbox, savedHtml } = await renderEditor("<ul><li>Text</li></ul>");
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    await waitFor(() => expect(textbox).toHaveFocus());
    const { view } = (textbox as HTMLElement & { editor: Editor }).editor;
    act(() => view.dispatch(view.state.tr.insertText("New ")));
    expect(savedHtml()).toContain("<strong>New </strong>");
  });

  it("returns to the text without an error when Escape closes the link box on Android", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
    const { textbox } = await renderEditor("<ul><li>Text</li></ul>");
    fireEvent.click(screen.getByRole("button", { name: "Link" }));
    fireEvent.keyDown(screen.getByLabelText("URL"), { key: "Escape" });
    await waitFor(() => expect(textbox).toHaveFocus());
  });

  it("keeps a link added from the toolbar", async () => {
    const { savedHtml } = await renderEditor("");
    fireEvent.click(screen.getByRole("button", { name: "Link" }));
    fireEvent.change(screen.getByLabelText("URL"), { target: { value: "https://example.com/a" } });
    fireEvent.change(screen.getByLabelText("Text (optional)"), { target: { value: "Policy" } });
    fireEvent.click(screen.getByRole("button", { name: "Save link" }));
    expect(savedHtml()).toBe('<p><a href="https://example.com/a">Policy</a></p>');
  });

  it.each([
    ["example.com", "https://example.com"],
    ["legal@example.com", "mailto:legal@example.com"],
    ["http://example.com/a", "http://example.com/a"],
  ])("keeps the link made by typing or pasting %s", async (text, href) => {
    const { textbox, savedHtml } = await renderEditor("");
    const { editor } = textbox as HTMLElement & { editor: Editor };
    const { view } = editor;
    for (const character of `${text} `) view.dispatch(view.state.tr.insertText(character));
    expect(savedHtml()).toContain(`<a href="${href}">${text}</a>`);

    editor.commands.clearContent();
    view.pasteText(text, new Event("paste") as ClipboardEvent);
    expect(savedHtml()).toBe(`<p><a href="${href}">${text}</a></p>`);
  });

  it("makes no link from a scheme that saving drops", async () => {
    const { textbox } = await renderEditor("");
    const { view } = (textbox as HTMLElement & { editor: Editor }).editor;
    view.pasteText("ftp://example.com/a ", new Event("paste") as ClipboardEvent);
    expect(textbox.querySelector("a")).toBeNull();
  });

  it("replaces the selected text instead of linking it to a scheme that saving drops", async () => {
    const { textbox, savedHtml } = await renderEditor("<p>Policy</p>");
    const { editor } = textbox as HTMLElement & { editor: Editor };
    editor.commands.selectAll();
    editor.view.pasteText("ftp://example.com/a", new Event("paste") as ClipboardEvent);
    expect(textbox.querySelector("a")).toBeNull();
    expect(savedHtml()).toBe("<p>ftp://example.com/a</p>");
  });

  it("refuses a link that saving would drop", async () => {
    await renderEditor("");
    fireEvent.click(screen.getByRole("button", { name: "Link" }));
    const url = screen.getByLabelText("URL") as HTMLInputElement;
    fireEvent.change(url, { target: { value: "ftp://example.com/a" } });
    expect(url.checkValidity()).toBe(false);
    fireEvent.change(url, { target: { value: "mailto:legal@example.com" } });
    expect(url.checkValidity()).toBe(true);
  });

  it("keeps the cells of a pasted table apart, one row on each line", async () => {
    const { textbox } = await renderEditor("<p></p>");
    const { editor } = textbox as HTMLElement & { editor: Editor };
    const table =
      "<table><tbody><tr><td>Name</td><td>Price</td></tr><tr><td>Pro</td><td>10</td></tr></tbody></table>";
    act(() => void editor.view.pasteHTML(table, new Event("paste") as ClipboardEvent));
    expect(editor.getText({ blockSeparator: "|" })).toMatch(/^Name Price ?\|Pro 10 ?$/);
  });

  it("does not let the browser leave the page to open a dropped file", async () => {
    const { textbox } = await renderEditor("<p>Text</p>");
    const surface = textbox.closest('[data-slot="rich-text-editor"]') as HTMLElement;
    const file = new File(["x"], "logo.png", { type: "image/png" });
    expect(fireEvent.drop(surface, { dataTransfer: { files: [file] } })).toBe(false);
  });

  it("does not report a change that nobody made when it opens", async () => {
    const onChange = vi.fn();
    render(
      <TooltipProvider>
        <RichTextEditor
          label="Terms of Service"
          content="<p>Saved text</p>"
          onChange={onChange}
          placeholder=""
        />
      </TooltipProvider>,
    );
    const textbox = await screen.findByRole("textbox", {}, { timeout: 10_000 });
    expect(textbox).toHaveTextContent("Saved text");
    expect(onChange).not.toHaveBeenCalled();
  });
});
