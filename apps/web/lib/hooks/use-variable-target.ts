"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import type { EmailTextField } from "@/lib/emails/email-templates";

interface Target {
  field: EmailTextField;
  editor: Editor;
}

export function useVariableTarget() {
  const [text, setText] = useState<Editor | null>(null);
  const [lastUsed, setLastUsed] = useState<Target | null>(null);
  const target = lastUsed && !lastUsed.editor.isDestroyed ? lastUsed : null;

  function insert(code: string) {
    const editor = target?.editor ?? text;
    if (!editor) return;
    const { doc, selection } = editor.state;
    const hasCaret = target !== null && selection.$from.parent.inlineContent;
    if (!hasCaret && !Selection.atEnd(doc).$from.parent.inlineContent) {
      const paragraph = { type: "paragraph", content: [{ type: "text", text: code }] };
      editor.chain().insertContentAt(doc.content.size, paragraph).focus().run();
      return;
    }
    editor
      .chain()
      .focus(hasCaret ? null : "end")
      .command(({ tr }) => {
        tr.insertText(code);
        return true;
      })
      .run();
  }

  return {
    field: target?.field ?? "body",
    insert,
    setText,
    onFocus: (field: EmailTextField) => (editor: Editor) => setLastUsed({ field, editor }),
  };
}
