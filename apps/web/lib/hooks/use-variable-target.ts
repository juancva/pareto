"use client";

import { useCallback, useState } from "react";
import type { Editor } from "@tiptap/react";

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
    const hasCaret = target !== null && editor.state.selection.$from.parent.inlineContent;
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
