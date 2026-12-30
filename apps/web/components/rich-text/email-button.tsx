import { createContext, type KeyboardEvent, useContext, useState } from "react";
import {
  Node,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditorState,
  type Editor,
  type NodeViewProps,
} from "@tiptap/react";
import { ArrowDown, ArrowUp, GripVertical, Link2, Lock, RectangleHorizontal } from "lucide-react";
import { cn } from "@repo/utils";

import { dropByHeight, moveBlock } from "@/components/rich-text/drop-by-height";
import { EmailLinkAddress } from "@/components/rich-text/email-link-field";
import { type LinkAddressProps, LinkPopoverContent } from "@/components/rich-text/link-popover";
import { placesOf } from "@/components/rich-text/single-block";
import { VariableLine, type VariableLineProps } from "@/components/rich-text/variable-line";
import { WrittenProblem } from "@/components/written-problem";
import { Button } from "@/components/ui/button";
import { ToolbarButton } from "@/components/ui/minimal-tiptap/components/toolbar-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EXAMPLE_LINK, linkAsWritten } from "@/lib/emails/email-templates";

export type EmailButtonFields = Pick<
  VariableLineProps,
  "value" | "variables" | "onChange" | "onFocus"
> & { problem: string; link: LinkAddressProps };

export const EmailButtonContext = createContext<(EmailButtonFields & { isOwn: boolean }) | null>(
  null,
);

export const EmailButton = Node.create({
  name: "emailButton",
  group: "emailBlock",
  atom: true,
  draggable: true,
  extendNodeSchema: ({ name }) => (name === "emailButton" ? { disableDropCursor: true } : {}),
  parseHTML: () => [{ tag: "div[data-email-button]" }],
  renderHTML: () => ["div", { "data-email-button": "" }],
  addNodeView: () => ReactNodeViewRenderer(ButtonInText),
  addProseMirrorPlugins() {
    return [dropByHeight(this.name)];
  },
});

const PROBLEM_ID = "email-button-problem";
const LINK_PROBLEM_ID = "email-button-link-problem";

type Step = 1 | -1;

function move(editor: Editor, place: number, step: Step) {
  const { doc } = editor.state;
  const neighbor = doc.maybeChild(doc.resolve(place).index() + step);
  if (!neighbor) return;
  const next = place + step * neighbor.nodeSize;
  moveBlock(editor.view, place, step === 1 ? next + 1 : next);
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return;
    const moved = editor.view.nodeDOM(next);
    if (!(moved instanceof HTMLElement)) return;
    moved.querySelector<HTMLElement>("[data-drag-handle]")?.focus();
  });
}

function pressWithKeys(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  event.currentTarget.click();
}

interface MoveHandleProps {
  isFirst: boolean;
  isLast: boolean;
  onMove: (step: Step) => void;
  onUndo: () => void;
}

function MoveHandle({ isFirst, isLast, onMove, onUndo }: MoveHandleProps) {
  const [isOpen, setIsOpen] = useState(false);

  function moveBy(step: Step) {
    setIsOpen(false);
    onMove(step);
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <span
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key === "z";
            if (!isUndo) return pressWithKeys(event);
            event.preventDefault();
            onUndo();
          }}
          data-drag-handle=""
          aria-label="Move the button"
          title="Drag to move the button, or press for options"
          className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute inset-y-0 -left-4 flex w-4 cursor-grab items-center justify-center rounded-sm outline-none after:absolute after:-inset-x-1 after:inset-y-0 focus-visible:ring-2 pointer-coarse:static pointer-coarse:order-last pointer-coarse:size-11"
        >
          <GripVertical className="size-4" aria-hidden />
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-0 p-1">
        <Button
          variant="ghost"
          size="sm"
          className="justify-start"
          disabled={isFirst}
          onClick={() => moveBy(-1)}
        >
          <ArrowUp />
          Move up
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="justify-start"
          disabled={isLast}
          onClick={() => moveBy(1)}
        >
          <ArrowDown />
          Move down
        </Button>
      </PopoverContent>
    </Popover>
  );
}

export function EmailButtonTool({ editor }: { editor: Editor }) {
  const [place] = placesOf(EmailButton.name, editor.state.doc);
  const hasButton = place !== undefined;

  function toggle() {
    if (hasButton) {
      editor
        .chain()
        .deleteRange({ from: place, to: place + 1 })
        .focus()
        .run();
      return;
    }
    const { $to } = editor.state.selection;
    const afterTheText = $to.depth > 0 ? $to.after(1) : $to.pos;
    editor.commands.insertContentAt(afterTheText, { type: EmailButton.name });
  }

  return (
    <ToolbarButton
      tooltip={hasButton ? "Remove the button" : "Add a button"}
      aria-label="Button"
      pressed={hasButton}
      isActive={hasButton}
      onClick={toggle}
    >
      <RectangleHorizontal className="size-5" aria-hidden />
    </ToolbarButton>
  );
}

function PrivateLink() {
  return (
    <p className="text-muted-foreground flex gap-1.5 text-xs wrap-anywhere">
      <Lock className="size-3.5 shrink-0" aria-hidden />
      <span>
        The link is locked: the app makes a private one for each email, and also prints it below.
        For example: <span className="font-mono">{EXAMPLE_LINK}</span>
      </span>
    </p>
  );
}

function ButtonLink(link: LinkAddressProps) {
  const [isOpen, setIsOpen] = useState(false);
  const written = linkAsWritten(link.address);
  const shownProblem = isOpen ? "" : (link.problem ?? "");

  return (
    <>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            aria-describedby={LINK_PROBLEM_ID}
            className={cn("max-w-full font-normal", shownProblem && "border-destructive")}
          >
            <Link2 className="text-muted-foreground" aria-hidden />
            <span className="sr-only">Link of the button:</span>
            {written && <span className="truncate">{written}</span>}
            <span className="text-muted-foreground underline underline-offset-4">
              {written ? "Edit link" : "Add a link"}
            </span>
          </Button>
        </PopoverTrigger>
        <LinkPopoverContent align="start">
          <EmailLinkAddress {...link} label="Link of the button" />
          <Button size="sm" className="self-end" onClick={() => setIsOpen(false)}>
            Done
          </Button>
        </LinkPopoverContent>
      </Popover>
      <WrittenProblem id={LINK_PROBLEM_ID}>{shownProblem}</WrittenProblem>
    </>
  );
}

function ButtonInText({ editor, getPos, selected }: NodeViewProps) {
  const fields = useContext(EmailButtonContext);
  const { isFirst, isLast } = useEditorState({
    editor,
    selector: ({ editor: { state } }) => {
      const index = state.doc.resolve(getPos() ?? 0).index();
      return { isFirst: index === 0, isLast: index === state.doc.childCount - 1 };
    },
  });
  if (!fields) return <NodeViewWrapper />;

  const { problem, link, isOwn, ...line } = fields;
  const moveBy = (step: Step) => move(editor, getPos() ?? 0, step);
  return (
    <NodeViewWrapper
      role="group"
      aria-label="Button"
      contentEditable={false}
      className="block-node flex flex-col items-start gap-2 pt-1 pb-3"
    >
      <div className="relative flex max-w-full items-center gap-1">
        <MoveHandle
          isFirst={isFirst}
          isLast={isLast}
          onMove={moveBy}
          onUndo={() => editor.commands.undo()}
        />
        <VariableLine
          {...line}
          label="Text of the button"
          problemId={PROBLEM_ID}
          isInvalid={problem !== ""}
          className={cn(
            "bg-foreground text-background focus-within:ring-ring [&_[data-variable]]:bg-background/20 [&_[data-variable]]:text-background max-w-full min-w-32 rounded-md text-center font-semibold ring-offset-2 *:block! *:px-4 *:py-3 focus-within:ring-2",
            selected && "ring-ring ring-2",
          )}
        />
      </div>
      <WrittenProblem id={PROBLEM_ID}>{problem}</WrittenProblem>
      {isOwn ? <ButtonLink {...link} /> : <PrivateLink />}
    </NodeViewWrapper>
  );
}
