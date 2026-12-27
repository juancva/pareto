"use client";

import { useState, type DragEvent } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";

import { createRichTextExtensions } from "@/components/rich-text/rich-text-extensions";
import { RichTextToolbar } from "@/components/rich-text/rich-text-toolbar";
import "@/components/ui/minimal-tiptap/styles/index.css";

const EDITOR_PROPS = {
  attributes: {
    autocomplete: "off",
    autocorrect: "off",
    autocapitalize: "off",
    class: "focus:outline-hidden",
  },
};

interface RichTextSurfaceProps {
  content: string;
  onChange?: (html: string) => void;
  placeholder?: string;
}

function stopBrowserFromOpeningFile(event: DragEvent) {
  if (event.dataTransfer.files.length > 0) event.preventDefault();
}

export function RichTextSurface({ content, onChange, placeholder = "" }: RichTextSurfaceProps) {
  const [extensions] = useState(() => createRichTextExtensions(placeholder));
  const [initialContent] = useState(content);
  const editor = useEditor({
    immediatelyRender: false,
    content: initialContent,
    extensions,
    editorProps: EDITOR_PROPS,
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
