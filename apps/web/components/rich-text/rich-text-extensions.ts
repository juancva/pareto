import { OrderedList } from "@tiptap/extension-list";
import { Typography } from "@tiptap/extension-typography";
import { Mark } from "@tiptap/react";
import { Placeholder, Selection } from "@tiptap/extensions";
import { StarterKit, type StarterKitOptions } from "@tiptap/starter-kit";

import { ResetMarksOnEnter } from "@/components/ui/minimal-tiptap/extensions/reset-marks-on-enter";
import { UnsetAllMarks } from "@/components/ui/minimal-tiptap/extensions/unset-all-marks";
import { RICH_TEXT_LINK_REGEXP, type RichTextFormat } from "@/lib/rich-text/formats";

type StarterKitFormat = Exclude<
  keyof StarterKitOptions,
  "document" | "dropcursor" | "gapcursor" | "listKeymap" | "text" | "trailingNode" | "undoRedo"
>;

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const canBecomeSavedLink = (url: string) =>
  RICH_TEXT_LINK_REGEXP.test(url) || !HAS_SCHEME.test(url);

const SAVED_FORMATS = {
  paragraph: { HTMLAttributes: { class: "text-node" } },
  hardBreak: {},
  heading: { HTMLAttributes: { class: "heading-node" } },
  bold: {},
  italic: {},
  underline: {},
  link: {
    enableClickSelection: true,
    openOnClick: false,
    defaultProtocol: "https",
    isAllowedUri: canBecomeSavedLink,
    HTMLAttributes: { class: "link", target: null, rel: null },
  },
  bulletList: { HTMLAttributes: { class: "list-node" } },
  listItem: {},
  blockquote: { HTMLAttributes: { class: "block-node" } },
} satisfies Record<Exclude<RichTextFormat, "orderedList">, object>;

const UNSAVED_FORMATS = {
  code: false,
  codeBlock: false,
  horizontalRule: false,
  strike: false,
} satisfies Record<Exclude<StarterKitFormat, RichTextFormat>, false>;

const PlainOrderedList = OrderedList.extend({ addAttributes: () => ({}) });

const SAVED_LINK_RULE = {
  tag: "a[href]",
  getAttrs: (element: HTMLElement) =>
    RICH_TEXT_LINK_REGEXP.test(element.getAttribute("href") ?? "") ? null : false,
} as const;

function keepOnlySavedLinks(link: Mark) {
  const { shouldAutoLink } = link.options;
  return link.extend({ parseHTML: () => [SAVED_LINK_RULE] }).configure({
    shouldAutoLink: (url: string) => canBecomeSavedLink(url) && shouldAutoLink(url),
  });
}

const StarterKitWithSavedLinks = StarterKit.extend({
  addExtensions() {
    return (this.parent?.() ?? []).map((extension) =>
      extension instanceof Mark && extension.name === "link"
        ? keepOnlySavedLinks(extension)
        : extension,
    );
  },
});

export function createRichTextExtensions(placeholder: string) {
  return [
    StarterKitWithSavedLinks.configure({
      ...SAVED_FORMATS,
      ...UNSAVED_FORMATS,
      orderedList: false,
      trailingNode: false,
      dropcursor: { width: 2, class: "ProseMirror-dropcursor border" },
    }),
    PlainOrderedList.configure({ HTMLAttributes: { class: "list-node" } }),
    Placeholder.configure({ placeholder }),
    ResetMarksOnEnter,
    Selection,
    Typography,
    UnsetAllMarks,
  ];
}
