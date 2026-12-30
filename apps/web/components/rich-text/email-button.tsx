import { createContext, useContext } from "react";
import {
  Node,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditorState,
  type Editor,
  type NodeViewProps,
} from "@tiptap/react";
import { ArrowDown, ArrowUp, GripVertical, Lock, RectangleHorizontal } from "lucide-react";
import { cn } from "@repo/utils";

import { EmailLinkAddress } from "@/components/rich-text/email-link-field";
import type { LinkAddressProps } from "@/components/rich-text/link-popover";
import { placesOf } from "@/components/rich-text/single-block";
import { VariableLine, type VariableLineProps } from "@/components/rich-text/variable-line";
import { WrittenProblem } from "@/components/written-problem";
import { Button } from "@/components/ui/button";
import { ToolbarButton } from "@/components/ui/minimal-tiptap/components/toolbar-button";
import { EXAMPLE_LINK } from "@/lib/emails/email-templates";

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
  parseHTML: () => [{ tag: "div[data-email-button]" }],
  renderHTML: () => ["div", { "data-email-button": "" }],
  addNodeView: () => ReactNodeViewRenderer(ButtonInText),
});

const PROBLEM_ID = "email-button-problem";

type Step = 1 | -1;

function move(editor: Editor, place: number, step: Step) {
  const { doc, tr } = editor.state;
  const button = doc.nodeAt(place);
  const neighbor = doc.maybeChild(doc.resolve(place).index() + step);
  if (!button || !neighbor) return;
  const next = place + step * neighbor.nodeSize;
  editor.view.dispatch(tr.delete(place, place + button.nodeSize).insert(next, button));
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return;
    const moved = editor.view.nodeDOM(next);
    if (!(moved instanceof HTMLElement)) return;
    moved.querySelector<HTMLElement>(`[data-step="${step}"]`)?.focus();
  });
}

interface MoveButtonProps {
  step: Step;
  isAtTheEdge: boolean;
  onMove: (step: Step) => void;
}

function MoveButton({ step, isAtTheEdge, onMove }: MoveButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      data-step={step}
      className="aria-disabled:opacity-50"
      aria-label={step === 1 ? "Move the button down" : "Move the button up"}
      aria-disabled={isAtTheEdge}
      onClick={() => !isAtTheEdge && onMove(step)}
    >
      {step === 1 ? <ArrowDown /> : <ArrowUp />}
    </Button>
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
      className="block-node flex flex-col gap-2 pt-1 pb-3"
    >
      <div className="flex items-center gap-1">
        <span
          data-drag-handle=""
          title="Drag to move the button"
          className="text-muted-foreground flex size-6 shrink-0 cursor-grab items-center justify-center pointer-coarse:size-11"
        >
          <GripVertical className="size-4" aria-hidden />
        </span>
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
        <MoveButton step={-1} isAtTheEdge={isFirst} onMove={moveBy} />
        <MoveButton step={1} isAtTheEdge={isLast} onMove={moveBy} />
      </div>
      <WrittenProblem id={PROBLEM_ID}>{problem}</WrittenProblem>
      {isOwn ? (
        <div className="text-sm">
          <EmailLinkAddress {...link} label="Link of the button" />
        </div>
      ) : (
        <PrivateLink />
      )}
    </NodeViewWrapper>
  );
}
