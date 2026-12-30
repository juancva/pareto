"use client";

import { getHTMLFromFragment, isNodeEmpty } from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";

import { createRichTextExtensions } from "@/components/rich-text/rich-text-extensions";
import { RichTextFrame, useRichTextEditor } from "@/components/rich-text/rich-text-frame";

interface RichTextSurfaceProps {
  label: string;
  content: string;
  onChange: (html: string, before: string) => void;
  placeholder: string;
}

const htmlOf = (document: Node) =>
  isNodeEmpty(document) ? "" : getHTMLFromFragment(document.content, document.type.schema);

export function RichTextSurface({ label, content, onChange, placeholder }: RichTextSurfaceProps) {
  const editor = useRichTextEditor({
    label,
    content,
    createExtensions: () => createRichTextExtensions({ placeholder }),
    onUpdate: ({ state }, before) => onChange(htmlOf(state.doc), htmlOf(before)),
  });
  return <RichTextFrame editor={editor} />;
}
