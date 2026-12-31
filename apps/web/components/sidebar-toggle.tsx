"use client";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { describeShortcut, useShortcutScope } from "@/lib/shortcuts";

const { label, ariaKeyShortcuts, keysOn } = describeShortcut("b");

export function SidebarToggle() {
  useShortcutScope();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <SidebarTrigger className="-ml-1" aria-keyshortcuts={ariaKeyShortcuts} />
      </TooltipTrigger>
      <TooltipContent>
        {label} <kbd className="font-sans opacity-70">{keysOn(navigator.platform)}</kbd>
      </TooltipContent>
    </Tooltip>
  );
}
