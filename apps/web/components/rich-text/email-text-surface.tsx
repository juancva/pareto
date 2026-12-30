"use client";

import { useEffect, useMemo } from "react";
import type { JSONContent } from "@tiptap/react";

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
import { createVariables, placeAt, type VariablePlace } from "@/components/rich-text/variables";
import {
  BLOCKS_OF_ACTION,
  type EmailAction,
  isSameEmail,
  linkProblem,
} from "@/lib/emails/email-templates";

interface EmailTextSurfaceProps {
  action: EmailAction;
  label: string;
  content: JSONContent;
  problemId: string;
  variables: readonly ListedOption[];
  button: EmailButtonFields;
  onChange: (document: JSONContent) => void;
  onReady: (place: VariablePlace) => void;
  onFocus: (place: VariablePlace) => void;
}

const EMAIL_BLOCKS = [
  { name: "emailButton", block: EmailButton },
  { name: "emailCode", block: EmailCode },
] as const;

const blocksOf = (action: EmailAction) =>
  EMAIL_BLOCKS.flatMap(({ name, block }) => {
    const allowed = BLOCKS_OF_ACTION[action][name];
    if (allowed === "none") return [];
    return [block, createSingleBlock(name, { isRequired: allowed === "one" })];
  });

function createEmailExtensions(action: EmailAction, variables: readonly ListedOption[]) {
  const blocks = blocksOf(action);
  return [
    ...createRichTextExtensions({
      placeholder: "Write the text of the email here...",
      topLevel: blocks.length === 0 ? "block+" : "(block | emailBlock)+",
      links: {
        keepsWhenPasted: canBecomeSavedLink,
        makesWhenTyped: (url) => linkProblem(withScheme(url)) === null,
      },
    }),
    createVariables(variables),
    ...blocks,
    RefuseImages,
  ];
}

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
  const isOwnButton = BLOCKS_OF_ACTION[action].emailButton === "optional";
  const attributes = useMemo(() => ({ "aria-describedby": problemId }), [problemId]);
  const editor = useRichTextEditor({
    label,
    content,
    attributes,
    createExtensions: () => createEmailExtensions(action, variables),
    onUpdate: (editor) => onChange(editor.getJSON()),
    onFocus: (editor) => onFocus(placeAt("caret", editor)),
  });

  useEffect(() => {
    if (editor) onReady(placeAt("end", editor));
  }, [editor, onReady]);

  useEffect(() => {
    if (!editor || isSameEmail({ body: content }, { body: editor.getJSON() })) return;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [editor, content]);

  return (
    <EmailButtonContext value={{ ...button, isOwn: isOwnButton }}>
      <RichTextFrame editor={editor} links={EMAIL_LINK_FIELD}>
        {editor && isOwnButton && <EmailButtonTool editor={editor} />}
      </RichTextFrame>
    </EmailButtonContext>
  );
}
