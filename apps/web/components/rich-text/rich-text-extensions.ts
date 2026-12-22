import { OrderedList } from "@tiptap/extension-list";
import { Typography } from "@tiptap/extension-typography";
import { Placeholder, Selection } from "@tiptap/extensions";
import { StarterKit, type StarterKitOptions } from "@tiptap/starter-kit";

import { ResetMarksOnEnter, UnsetAllMarks } from "@/components/ui/minimal-tiptap/extensions";
import { RICH_TEXT_LINK_REGEXP, type RichTextFormat } from "@/lib/rich-text/formats";

type StarterKitFormat = Exclude<
  keyof StarterKitOptions,
  "document" | "dropcursor" | "gapcursor" | "listKeymap" | "text" | "trailingNode" | "undoRedo"
>;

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
    isAllowedUri: (url: string) => RICH_TEXT_LINK_REGEXP.test(url),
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

export function createRichTextExtensions(placeholder: string) {
  return [
    StarterKit.configure({
      ...SAVED_FORMATS,
      ...UNSAVED_FORMATS,
      orderedList: false,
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
