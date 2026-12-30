"use client";

import { createRichTextExtensions } from "@/components/rich-text/rich-text-extensions";
import { RichTextFrame, useRichTextEditor } from "@/components/rich-text/rich-text-frame";

interface RichTextSurfaceProps {
  label: string;
  content: string;
  onChange: (html: string) => void;
  placeholder: string;
}

export function RichTextSurface({ label, content, onChange, placeholder }: RichTextSurfaceProps) {
  const editor = useRichTextEditor({
    label,
    content,
    createExtensions: () => createRichTextExtensions({ placeholder }),
    onUpdate: (editor) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });
  return <RichTextFrame editor={editor} />;
}
