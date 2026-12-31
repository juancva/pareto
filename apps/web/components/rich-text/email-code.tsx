import { Node, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Lock } from "lucide-react";
import { cn } from "@repo/utils";

import { EXAMPLE_CODE } from "@/lib/emails/email-templates";

export const EmailCode = Node.create({
  name: "emailCode",
  group: "emailBlock",
  atom: true,
  parseHTML: () => [{ tag: "div[data-email-code]" }],
  renderHTML: () => ["div", { "data-email-code": "" }],
  addNodeView: () => ReactNodeViewRenderer(CodeInText),
});

function CodeInText({ selected }: NodeViewProps) {
  return (
    <NodeViewWrapper
      role="group"
      aria-label="Code"
      contentEditable={false}
      className="block-node flex flex-col gap-2 pt-1 pb-3"
    >
      <p
        className={cn(
          "bg-muted rounded-md px-6 py-3 font-mono text-2xl ring-offset-2",
          selected && "ring-ring ring-2",
        )}
      >
        {EXAMPLE_CODE}
      </p>
      <p className="text-muted-foreground flex gap-1.5 text-xs">
        <Lock className="size-3.5 shrink-0" aria-hidden />
        An example. The app writes a new code in each email, so it cannot be changed or removed.
      </p>
    </NodeViewWrapper>
  );
}
