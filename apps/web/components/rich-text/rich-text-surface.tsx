"use client";

import { useMemo, useState, type DragEvent } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";

import { createRichTextExtensions } from "@/components/rich-text/rich-text-extensions";
import { RichTextToolbar } from "@/components/rich-text/rich-text-toolbar";
import "@/components/ui/minimal-tiptap/styles/index.css";

const EDITABLE_ATTRIBUTES = {
  "aria-multiline": "true",
  autocomplete: "off",
  autocorrect: "off",
  autocapitalize: "off",
  class: "focus:outline-hidden",
};

interface RichTextSurfaceProps {
  label: string;
  content: string;
  onChange?: (html: string) => void;
  placeholder?: string;
}

function stopBrowserFromOpeningFile(event: DragEvent) {
  if (event.dataTransfer.files.length > 0) event.preventDefault();
}

export function RichTextSurface({
  label,
  content,
  onChange,
  placeholder = "",
}: RichTextSurfaceProps) {
  const [extensions] = useState(() => createRichTextExtensions(placeholder));
  const [initialContent] = useState(content);
  const editorProps = useMemo(
    () => ({ attributes: { ...EDITABLE_ATTRIBUTES, "aria-label": label } }),
    [label],
  );
  const editor = useEditor({
    immediatelyRender: false,
    content: initialContent,
    extensions,
    editorProps,
    onUpdate: ({ editor }) => onChange?.(editor.isEmpty ? "" : editor.getHTML()),
  });
  useEditorState({ editor, selector: ({ transactionNumber }) => transactionNumber });

  if (!editor) return null;

  return (
    <div
      data-slot="rich-text-editor"
      onDrop={stopBrowserFromOpeningFile}
      className="border-input focus-within:border-ring focus-within:ring-ring/50 flex h-auto w-full flex-col rounded-md border shadow-xs focus-within:ring-[3px]"
    >
      <RichTextToolbar editor={editor} />
      <EditorContent editor={editor} className="minimal-tiptap-editor min-h-64 p-4" />
    </div>
  );
}
