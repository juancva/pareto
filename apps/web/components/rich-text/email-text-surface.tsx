"use client";

import { useEffect, useRef } from "react";
import { Node, type JSONContent } from "@tiptap/react";

import { createRichTextExtensions } from "@/components/rich-text/rich-text-extensions";
import { RichTextFrame, useRichTextEditor } from "@/components/rich-text/rich-text-frame";

const EmailButton = Node.create({
  name: "emailButton",
  group: "block",
  atom: true,
  draggable: true,
  parseHTML: () => [{ tag: "div[data-email-button]" }],
  renderHTML: () => [
    "div",
    {
      "data-email-button": "",
      class:
        "block-node bg-primary text-primary-foreground rounded-md px-4 py-2 text-center text-sm font-medium",
    },
    "Button",
  ],
});

interface EmailTextSurfaceProps {
  label: string;
  content: JSONContent;
  onChange: (document: JSONContent) => void;
}

export function EmailTextSurface({ label, content, onChange }: EmailTextSurfaceProps) {
  const shown = useRef(JSON.stringify(content));
  const editor = useRichTextEditor({
    label,
    content,
    createExtensions: () => [
      ...createRichTextExtensions("Write the text of the email here..."),
      EmailButton,
    ],
    onUpdate: (editor) => {
      const document = editor.getJSON();
      shown.current = JSON.stringify(document);
      onChange(document);
    },
  });

  useEffect(() => {
    const latest = JSON.stringify(content);
    if (!editor || latest === shown.current) return;
    shown.current = latest;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [editor, content]);

  return <RichTextFrame editor={editor} />;
}
