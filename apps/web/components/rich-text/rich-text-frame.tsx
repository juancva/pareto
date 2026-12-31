"use client";

import { useMemo, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Content,
  type Editor,
  type Extensions,
} from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";

import type { LinkField } from "@/components/rich-text/link-popover";
import { RichTextToolbar } from "@/components/rich-text/rich-text-toolbar";
import "@/components/ui/minimal-tiptap/styles/index.css";

const EDITABLE_ATTRIBUTES = {
  "aria-multiline": "true",
  autocomplete: "off",
  autocorrect: "off",
  autocapitalize: "off",
  class: "min-h-64 p-4 focus:outline-hidden",
};

interface RichTextEditorOptions {
  label: string;
  content: Content;
  createExtensions: () => Extensions;
  attributes?: Record<string, string>;
  onUpdate: (editor: Editor, before: Node) => void;
  onFocus?: (editor: Editor) => void;
}

export function useRichTextEditor({
  label,
  content,
  createExtensions,
  attributes,
  onUpdate,
  onFocus,
}: RichTextEditorOptions): Editor | null {
  const [extensions] = useState(createExtensions);
  const [initialContent] = useState(content);
  const editorProps = useMemo(
    () => ({ attributes: { ...EDITABLE_ATTRIBUTES, "aria-label": label, ...attributes } }),
    [label, attributes],
  );
  const editor = useEditor({
    immediatelyRender: false,
    content: initialContent,
    extensions,
    editorProps,
    onUpdate: ({ editor, transaction }) => onUpdate(editor, transaction.before),
    onFocus: ({ editor }) => onFocus?.(editor),
  });
  useEditorState({ editor, selector: ({ transactionNumber }) => transactionNumber });
  return editor;
}

function stopBrowserFromOpeningFile(event: DragEvent) {
  if (event.dataTransfer.files.length > 0) event.preventDefault();
}

function keepEditorShortcutFromTheApp(event: KeyboardEvent) {
  const isBold = event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey);
  if (isBold || event.defaultPrevented) event.stopPropagation();
}

interface RichTextFrameProps {
  editor: Editor | null;
  links?: LinkField;
  children?: ReactNode;
}

export function RichTextFrame({ editor, links, children }: RichTextFrameProps) {
  if (!editor) return null;

  return (
    <div
      data-slot="rich-text-editor"
      onKeyDown={keepEditorShortcutFromTheApp}
      onDrop={stopBrowserFromOpeningFile}
      className="border-input focus-within:border-ring focus-within:ring-ring/50 flex h-auto w-full flex-col rounded-md border shadow-xs focus-within:ring-[3px]"
    >
      <RichTextToolbar editor={editor} links={links}>
        {children}
      </RichTextToolbar>
      <EditorContent editor={editor} className="minimal-tiptap-editor max-md:text-base" />
    </div>
  );
}
