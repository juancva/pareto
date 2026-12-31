"use client";

import { useEffect, useRef, type FocusEvent, type ReactNode } from "react";

import { cn } from "@repo/utils";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarMenuButton, useSidebar } from "@/components/ui/sidebar";

export const AS_HIGH_AS_IN_THE_RAIL = "md:h-8 md:p-0 md:pr-2";

interface SidebarDropdownProps {
  tooltip: string;
  trigger: ReactNode;
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
}

export function SidebarDropdown({
  tooltip,
  trigger,
  onOpenChange,
  children,
}: SidebarDropdownProps) {
  const { isMobile } = useSidebar();
  const isFocusReturning = useRef(false);
  const isMenuOpen = useRef(false);

  useEffect(
    () => () => {
      if (isMenuOpen.current) onOpenChange(false);
    },
    [onOpenChange],
  );

  const changeOpen = (isOpen: boolean) => {
    isMenuOpen.current = isOpen;
    isFocusReturning.current = !isOpen;
    onOpenChange(isOpen);
  };

  const keepTooltipClosedWhenFocusReturns = (event: FocusEvent) => {
    if (isFocusReturning.current) event.preventDefault();
    isFocusReturning.current = false;
  };

  return (
    <DropdownMenu onOpenChange={changeOpen}>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          size="lg"
          tooltip={isMobile ? undefined : tooltip}
          onFocus={keepTooltipClosedWhenFocusReturns}
          className={cn(
            AS_HIGH_AS_IN_THE_RAIL,
            "data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground",
          )}
        >
          {trigger}
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      {children}
    </DropdownMenu>
  );
}
