import { useRef, type FocusEvent, type MouseEvent } from "react";
import type { Editor } from "@tiptap/react";
import { TextQuote } from "lucide-react";

import { LinkPopover } from "@/components/rich-text/link-popover";
import { SectionFour } from "@/components/ui/minimal-tiptap/components/section/four";
import { SectionOne } from "@/components/ui/minimal-tiptap/components/section/one";
import { SectionTwo } from "@/components/ui/minimal-tiptap/components/section/two";
import { ToolbarButton } from "@/components/ui/minimal-tiptap/components/toolbar-button";
import { Separator } from "@/components/ui/separator";

function ToolbarDivider() {
  return <Separator orientation="vertical" className="mx-2" />;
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

export function RichTextToolbar({ editor }: { editor: Editor }) {
  const focusOnText = useFocusOnTextAfterMenuChoice(editor);

  return (
    <div
      className="border-border flex min-h-12 shrink-0 overflow-x-auto border-b px-2 py-1"
      {...focusOnText}
    >
      <div className="flex w-max items-center gap-px">
        <SectionOne editor={editor} />
        <ToolbarDivider />
        <SectionTwo
          editor={editor}
          activeActions={["bold", "italic", "underline", "clearFormatting"]}
          mainActionCount={3}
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
        <LinkPopover editor={editor} />
      </div>
    </div>
  );
}
