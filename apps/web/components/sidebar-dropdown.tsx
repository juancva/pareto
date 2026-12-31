"use client";

import { useEffect, useRef, type FocusEvent, type ReactNode } from "react";

import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SidebarMenuButton, useSidebar } from "@/components/ui/sidebar";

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

  useEffect(() => () => onOpenChange(false), [onOpenChange]);

  const changeOpen = (isOpen: boolean) => {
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
          className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
        >
          {trigger}
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      {children}
    </DropdownMenu>
  );
}
