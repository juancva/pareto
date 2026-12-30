"use client";

import { useEffect, useMemo } from "react";
import { EditorContent, Extension, Node } from "@tiptap/react";
import { UndoRedo } from "@tiptap/extensions";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { cn } from "@repo/utils";

import type { ListedOption } from "@/components/option-list";
import { useRichTextEditor } from "@/components/rich-text/rich-text-frame";
import { createVariables, placeAt, type VariablePlace } from "@/components/rich-text/variables";

const OneLine = Node.create({ name: "doc", topNode: true, content: "text*" });
const PlainText = Node.create({ name: "text", group: "inline" });

function pasteOnOneLine(view: EditorView, { clipboardData }: ClipboardEvent): boolean {
  const pasted = clipboardData?.getData("text/plain").replace(/\s+/g, " ");
  if (pasted) view.dispatch(view.state.tr.insertText(pasted).scrollIntoView());
  return true;
}

const StayOnOneLine = Extension.create({
  name: "stayOnOneLine",
  addKeyboardShortcuts: () => ({ Enter: () => true, "Shift-Enter": () => true }),
  addProseMirrorPlugins: () => [new Plugin({ props: { handlePaste: pasteOnOneLine } })],
});

const toDocument = (text: string) => ({
  type: "doc",
  content: text ? [{ type: "text", text }] : [],
});

export interface VariableLineProps {
  label: string;
  value: string;
  problemId: string;
  isInvalid: boolean;
  variables: readonly ListedOption[];
  className?: string;
  onChange: (value: string) => void;
  onFocus: (place: VariablePlace) => void;
}

export function VariableLine({
  label,
  value,
  problemId,
  isInvalid,
  variables,
  className,
  onChange,
  onFocus,
}: VariableLineProps) {
  const attributes = useMemo(
    () => ({
      "aria-multiline": "false",
      "aria-required": "true",
      "aria-invalid": String(isInvalid),
      "aria-describedby": problemId,
      class: "outline-hidden wrap-anywhere",
    }),
    [isInvalid, problemId],
  );
  const editor = useRichTextEditor({
    label,
    content: toDocument(value),
    attributes,
    createExtensions: () => [
      OneLine,
      PlainText,
      UndoRedo,
      StayOnOneLine,
      createVariables(variables),
    ],
    onUpdate: (editor) => onChange(editor.getText()),
    onFocus: (editor) => onFocus(placeAt("caret", editor)),
  });

  useEffect(() => {
    if (!editor || editor.getText() === value) return;
    editor.commands.setContent(toDocument(value), { emitUpdate: false });
  }, [editor, value]);

  return (
    <EditorContent editor={editor} className={cn("min-w-0 text-base md:text-sm", className)} />
  );
}
