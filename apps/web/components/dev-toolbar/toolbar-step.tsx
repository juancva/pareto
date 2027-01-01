import type { ComponentProps, KeyboardEvent, MouseEvent, ReactNode } from "react";
import { flushSync } from "react-dom";
import { SearchIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ToolbarStepProps {
  title: string;
  filter: ReactNode;
  searchLabel: string;
  search: string;
  onSearch: (search: string) => void;
  children: ReactNode;
}

function moveWithArrows(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const { currentTarget, target } = event;
  if (!(target instanceof Node)) return;
  const stops = [
    ...currentTarget.querySelectorAll<HTMLElement>("input, [data-toolbar-row]:enabled"),
  ];
  const isBeyond = (side: number) => (stop: HTMLElement) =>
    Boolean(target.compareDocumentPosition(stop) & side);
  const next =
    event.key === "ArrowDown"
      ? stops.find(isBeyond(Node.DOCUMENT_POSITION_FOLLOWING))
      : stops.findLast(isBeyond(Node.DOCUMENT_POSITION_PRECEDING));
  if (!next) return;
  event.preventDefault();
  next.focus();
}

export function changeInView({ currentTarget }: MouseEvent, change: () => void) {
  flushSync(change);
  currentTarget.parentElement?.scrollIntoView({ block: "nearest" });
}

export function ToolbarStep({
  title,
  filter,
  searchLabel,
  search,
  onSearch,
  children,
}: ToolbarStepProps) {
  return (
    <section aria-label={title} className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 pt-5">
      <div className="flex min-h-9 items-center gap-2 px-5">
        <p className="min-w-0 flex-1 truncate text-base font-semibold">{title}</p>
        {filter}
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3" onKeyDown={moveWithArrows}>
        <div className="relative mx-5">
          <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            autoFocus
            aria-label={searchLabel}
            placeholder={searchLabel}
            className="pl-9"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </div>
        <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 pb-4">{children}</ul>
      </div>
    </section>
  );
}

export function StepRow({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      data-toolbar-row
      variant="ghost"
      className={cn(
        "w-full justify-start gap-3 px-2 font-normal not-hover:aria-expanded:bg-transparent",
        className,
      )}
      {...props}
    />
  );
}

export function NothingFound({ children }: { children: ReactNode }) {
  return <li className="text-muted-foreground px-2 py-3 text-sm">{children}</li>;
}
