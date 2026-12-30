"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Editor, Extensions, JSONContent } from "@tiptap/react";

import type { ListedOption } from "@/components/option-list";
import {
  EmailButton,
  EmailButtonContext,
  type EmailButtonFields,
  EmailButtonTool,
} from "@/components/rich-text/email-button";
import { EmailCode } from "@/components/rich-text/email-code";
import { EMAIL_LINK_FIELD } from "@/components/rich-text/email-link-field";
import { RefuseImages } from "@/components/rich-text/refuse-images";
import {
  canBecomeSavedLink,
  createRichTextExtensions,
  withScheme,
} from "@/components/rich-text/rich-text-extensions";
import { RichTextFrame, useRichTextEditor } from "@/components/rich-text/rich-text-frame";
import { createSingleBlock } from "@/components/rich-text/single-block";
import { createVariables } from "@/components/rich-text/variables";
import { type EmailAction, linkProblem } from "@/lib/emails/email-templates";

interface EmailTextSurfaceProps {
  action: EmailAction;
  label: string;
  content: JSONContent;
  problemId: string;
  variables: readonly ListedOption[];
  button: Omit<EmailButtonFields, "variables">;
  onChange: (document: JSONContent) => void;
  onReady: (editor: Editor) => void;
  onFocus: (editor: Editor) => void;
}

const BLOCKS_OF_ACTION: Record<EmailAction, Extensions> = {
  link: [EmailButton, createSingleBlock(EmailButton.name, { isRequired: true })],
  code: [EmailCode, createSingleBlock(EmailCode.name, { isRequired: true })],
  own: [EmailButton, createSingleBlock(EmailButton.name, { isRequired: false })],
  none: [],
};

const createEmailExtensions = (action: EmailAction, variables: readonly ListedOption[]) => [
  ...createRichTextExtensions({
    placeholder: "Write the text of the email here...",
    topLevel: action === "none" ? "block+" : "(block | emailBlock)+",
    links: {
      keepsWhenPasted: canBecomeSavedLink,
      makesWhenTyped: (url) => linkProblem(withScheme(url)) === null,
    },
  }),
  createVariables(variables),
  ...BLOCKS_OF_ACTION[action],
  RefuseImages,
];

export function EmailTextSurface({
  action,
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
    createExtensions: () => createEmailExtensions(action, variables),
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
      <RichTextFrame editor={editor} links={EMAIL_LINK_FIELD}>
        {editor && action === "own" && <EmailButtonTool editor={editor} />}
      </RichTextFrame>
    </EmailButtonContext>
  );
}
