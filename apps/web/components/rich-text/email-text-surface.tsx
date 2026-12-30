"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Editor, JSONContent } from "@tiptap/react";

import type { ListedOption } from "@/components/option-list";
import {
  EmailButton,
  EmailButtonContext,
  type EmailButtonLabel,
} from "@/components/rich-text/email-button";
import { EMAIL_LINK_FIELD } from "@/components/rich-text/email-link-field";
import { RefuseImages } from "@/components/rich-text/refuse-images";
import { createRequiredBlock } from "@/components/rich-text/required-block";
import {
  canBecomeSavedLink,
  createRichTextExtensions,
  withScheme,
} from "@/components/rich-text/rich-text-extensions";
import { RichTextFrame, useRichTextEditor } from "@/components/rich-text/rich-text-frame";
import { createVariables } from "@/components/rich-text/variables";
import { linkProblem } from "@/lib/emails/email-templates";

interface EmailTextSurfaceProps {
  label: string;
  content: JSONContent;
  problemId: string;
  variables: readonly ListedOption[];
  button: Omit<EmailButtonLabel, "variables">;
  onChange: (document: JSONContent) => void;
  onReady: (editor: Editor) => void;
  onFocus: (editor: Editor) => void;
}

const createEmailExtensions = (variables: readonly ListedOption[]) => [
  ...createRichTextExtensions({
    placeholder: "Write the text of the email here...",
    topLevel: "(block | emailBlock)+",
    links: {
      keepsWhenPasted: canBecomeSavedLink,
      makesWhenTyped: (url) => linkProblem(withScheme(url)) === null,
    },
  }),
  createVariables(variables),
  EmailButton,
  createRequiredBlock(EmailButton.name),
  RefuseImages,
];

export function EmailTextSurface({
  label,
  content,
  problemId,
  variables,
  button,
  onChange,
  onReady,
  onFocus,
}: EmailTextSurfaceProps) {
  const shown = useRef(JSON.stringify(content));
  const attributes = useMemo(() => ({ "aria-describedby": problemId }), [problemId]);
  const editor = useRichTextEditor({
    label,
    content,
    attributes,
    createExtensions: () => createEmailExtensions(variables),
    onUpdate: (editor) => {
      const document = editor.getJSON();
      shown.current = JSON.stringify(document);
      onChange(document);
    },
    onFocus,
  });

  useEffect(() => {
    if (editor) onReady(editor);
  }, [editor, onReady]);

  useEffect(() => {
    const latest = JSON.stringify(content);
    if (!editor || latest === shown.current) return;
    shown.current = latest;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [editor, content]);

  return (
    <EmailButtonContext value={{ ...button, variables }}>
      <RichTextFrame editor={editor} links={EMAIL_LINK_FIELD} />
    </EmailButtonContext>
  );
}
