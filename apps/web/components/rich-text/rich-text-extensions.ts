import { OrderedList } from "@tiptap/extension-list";
import { Typography } from "@tiptap/extension-typography";
import { Extension, Mark, Node } from "@tiptap/react";
import { Plugin } from "@tiptap/pm/state";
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

export const canBecomeSavedLink = (url: string) =>
  RICH_TEXT_LINK_REGEXP.test(url) || !HAS_SCHEME.test(url);

export const withScheme = (url: string) => (HAS_SCHEME.test(url) ? url : `https://${url}`);

interface LinkPolicy {
  keepsWhenPasted: (href: string) => boolean;
  makesWhenTyped: (url: string) => boolean;
}

const SAVED_LINKS: LinkPolicy = {
  keepsWhenPasted: (href) => RICH_TEXT_LINK_REGEXP.test(href),
  makesWhenTyped: canBecomeSavedLink,
};

interface RichTextOptions {
  placeholder: string;
  links?: LinkPolicy;
  topLevel?: string;
}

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

const TABLE_TAG = /<(\/?)(table|thead|tbody|tfoot|colgroup|col|tr|t[dh])\b[^>]*>/gi;

const PastedTableAsLines = Extension.create({
  name: "pastedTableAsLines",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        transformPastedHTML: (html) =>
          html.replace(TABLE_TAG, (_tag, slash: string, name: string) => {
            if (name.toLowerCase() === "tr") return `<${slash}div>`;
            return slash && /^t[dh]$/i.test(name) ? " " : "";
          }),
      },
    }),
  ],
});

function keepOnlyLinksOf({ keepsWhenPasted, makesWhenTyped }: LinkPolicy, link: Mark) {
  const { shouldAutoLink } = link.options;
  const rule = {
    tag: "a[href]",
    getAttrs: (element: HTMLElement) =>
      keepsWhenPasted(element.getAttribute("href") ?? "") ? null : false,
  } as const;
  return link.extend({ parseHTML: () => [rule] }).configure({
    shouldAutoLink: (url: string) => makesWhenTyped(url) && shouldAutoLink(url),
  });
}

const starterKitWith = (links: LinkPolicy) =>
  StarterKit.extend({
    addExtensions() {
      return (this.parent?.() ?? []).map((extension) =>
        extension instanceof Mark && extension.name === "link"
          ? keepOnlyLinksOf(links, extension)
          : extension,
      );
    },
  });

export function createRichTextExtensions({
  placeholder,
  links = SAVED_LINKS,
  topLevel = "block+",
}: RichTextOptions) {
  return [
    Node.create({ name: "doc", topNode: true, content: topLevel }),
    starterKitWith(links).configure({
      ...SAVED_FORMATS,
      ...UNSAVED_FORMATS,
      document: false,
      orderedList: false,
      trailingNode: false,
      dropcursor: { width: 2, class: "ProseMirror-dropcursor border" },
    }),
    PlainOrderedList.configure({ HTMLAttributes: { class: "list-node" } }),
    PastedTableAsLines,
    Placeholder.configure({ placeholder }),
    ResetMarksOnEnter,
    Selection,
    Typography,
    UnsetAllMarks,
  ];
}
