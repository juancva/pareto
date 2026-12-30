import { useRef, type FocusEvent, type MouseEvent, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import { TextQuote } from "lucide-react";

import { type LinkField, LinkPopover } from "@/components/rich-text/link-popover";
import { SectionFour } from "@/components/ui/minimal-tiptap/components/section/four";
import { SectionOne } from "@/components/ui/minimal-tiptap/components/section/one";
import { SectionTwo } from "@/components/ui/minimal-tiptap/components/section/two";
import { ToolbarButton } from "@/components/ui/minimal-tiptap/components/toolbar-button";
import { Separator } from "@/components/ui/separator";
import { useIsMobile } from "@/lib/hooks/use-mobile";

function ToolbarDivider() {
  return <Separator orientation="vertical" className="mx-0 @md:mx-2" />;
}

function useFocusOnTextAfterMenuChoice(editor: Editor) {
  const hasChosen = useRef(false);

  return {
    onClick: ({ target }: MouseEvent) => {
      hasChosen.current = target instanceof Element && target.closest("[role=menuitem]") !== null;
    },
    onFocus: ({ currentTarget, target }: FocusEvent) => {
      const isMenuStillOpen = !currentTarget.contains(target);
      if (isMenuStillOpen || !hasChosen.current) return;
      hasChosen.current = false;
      editor.commands.focus();
    },
  };
}

interface RichTextToolbarProps {
  editor: Editor;
  links?: LinkField;
  children?: ReactNode;
}

export function RichTextToolbar({ editor, links, children }: RichTextToolbarProps) {
  const focusOnText = useFocusOnTextAfterMenuChoice(editor);
  const isPhone = useIsMobile();

  return (
    <div
      className="border-border @container flex min-h-12 shrink-0 overflow-x-auto border-b px-2 py-1"
      {...focusOnText}
    >
      <div className="flex w-max items-center gap-px">
        <SectionOne editor={editor} />
        <ToolbarDivider />
        <SectionTwo
          editor={editor}
          activeActions={["bold", "italic", "underline", "clearFormatting"]}
          mainActionCount={isPhone ? 2 : 3}
        />
        <ToolbarDivider />
        <SectionFour editor={editor} />
        <ToolbarDivider />
        <ToolbarButton
          tooltip="Blockquote"
          aria-label="Blockquote"
          isActive={editor.isActive("blockquote")}
          disabled={!editor.can().toggleBlockquote()}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <TextQuote className="size-5" aria-hidden />
        </ToolbarButton>
        <LinkPopover editor={editor} links={links} />
        {children}
      </div>
    </div>
  );
}
