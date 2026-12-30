"use client";

import { useCallback, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";

interface Target {
  name: string;
  editor: Editor;
}

const TEXT = "Text";
const SUBJECT = "Subject";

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
    name: target?.name ?? TEXT,
    isSubject: target?.name === SUBJECT,
    insert,
    setText,
    onSubjectFocus: useCallback((editor: Editor) => setLastUsed({ name: SUBJECT, editor }), []),
    onTextFocus: useCallback((editor: Editor) => setLastUsed({ name: TEXT, editor }), []),
    onButtonFocus: useCallback(
      (editor: Editor) => setLastUsed({ name: "Text of the button", editor }),
      [],
    ),
  };
}
