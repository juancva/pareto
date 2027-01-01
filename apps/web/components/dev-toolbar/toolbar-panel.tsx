import type { ReactNode } from "react";
import { FormAlert } from "@/components/form-alert";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface ToolbarPanelProps {
  label: string;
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
        className="max-h-(--radix-popover-content-available-height) w-120 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto p-0"
      >
        <fieldset disabled={isChanging} className="min-w-0">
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
