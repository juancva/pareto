import type { ComponentProps, KeyboardEvent, ReactNode } from "react";
import { SearchIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ToolbarColumnProps {
  title: string;
  filter: ReactNode;
  searchLabel: string;
  search: string;
  onSearch: (search: string) => void;
  isFocusedOnOpen?: boolean;
  children: ReactNode;
}

function moveWithArrows(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const { currentTarget, target } = event;
  if (!(target instanceof Node)) return;
  const stops = [...currentTarget.querySelectorAll<HTMLElement>("input, [data-toolbar-row]")];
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

export function ToolbarColumn({
  title,
  filter,
  searchLabel,
  search,
  onSearch,
  isFocusedOnOpen = false,
  children,
}: ToolbarColumnProps) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-3 pt-4">
      <div className="flex h-8 items-center justify-between gap-3 px-4">
        <p className="truncate font-medium">{title}</p>
        {filter}
      </div>
      <div className="flex min-w-0 flex-col gap-3" onKeyDown={moveWithArrows}>
        <div className="relative mx-4">
          <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            autoFocus={isFocusedOnOpen}
            aria-label={searchLabel}
            placeholder={searchLabel}
            className="h-8 pl-10"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </div>
        <ul className="flex h-52 flex-col gap-1 overflow-y-auto px-4 pb-4 sm:h-101">{children}</ul>
      </div>
    </section>
  );
}

export function ColumnRow({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      data-toolbar-row
      variant="ghost"
      className={cn("w-full justify-start gap-3 px-3 font-normal", className)}
      {...props}
    />
  );
}

export function NothingFound({ children }: { children: ReactNode }) {
  return <li className="text-muted-foreground p-3 text-sm">{children}</li>;
}
