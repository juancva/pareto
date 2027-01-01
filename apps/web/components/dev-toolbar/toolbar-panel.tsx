import type { ReactNode } from "react";
import { cn } from "@repo/utils";
import { FormAlert } from "@/components/form-alert";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface ToolbarPanelProps {
  label: string;
  heightClassName?: string;
  button: ReactNode;
  isModal: boolean;
  isOpen: boolean;
  isChanging: boolean;
  problem: string | null;
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function ToolbarPanel({
  label,
  heightClassName,
  button,
  isModal,
  isOpen,
  isChanging,
  problem,
  onOpenChange,
  children,
  footer,
}: ToolbarPanelProps) {
  return (
    <Popover modal={isModal} open={isOpen} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{button}</PopoverTrigger>
      <PopoverContent
        aria-label={label}
        aria-busy={isChanging}
        side="top"
        align="end"
        collisionPadding={16}
        className={cn(
          "max-h-(--radix-popover-content-available-height) w-120 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0",
          heightClassName,
        )}
      >
        <fieldset disabled={isChanging} className="flex min-h-64 min-w-0 flex-1 flex-col">
          {children}
        </fieldset>
        {problem && (
          <div className="px-5 pb-4">
            <FormAlert message={problem} />
          </div>
        )}
        {footer}
      </PopoverContent>
    </Popover>
  );
}
