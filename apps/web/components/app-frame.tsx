"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { ConnectionProvider } from "@/components/connection-notice";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { useSidebarPeek } from "@/lib/hooks/use-sidebar-peek";
import { fillsTheScreen } from "@/lib/routes";
import { saveSidebarChoiceOverTheProvider } from "@/lib/sidebar-choice";
import { cn } from "@repo/utils";

interface AppFrameProps {
  isSidebarOpen: boolean;
  children: ReactNode;
}

export function AppFrame({ isSidebarOpen, children }: AppFrameProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(isSidebarOpen);

  if (fillsTheScreen(pathname)) {
    return (
      <ConnectionProvider>
        <main id="main-content" className="h-svh overflow-y-auto">
          {children}
        </main>
      </ConnectionProvider>
    );
  }

  return (
    <SidebarFrame isOpen={isOpen} onOpenChange={setIsOpen}>
      <SidebarInset className="overflow-hidden">
        <ConnectionProvider>
          <SiteHeader />
          <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
            {children}
          </main>
        </ConnectionProvider>
      </SidebarInset>
    </SidebarFrame>
  );
}

interface SidebarFrameProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  children: ReactNode;
}

function SidebarFrame({ isOpen, onOpenChange, children }: SidebarFrameProps) {
  const peek = useSidebarPeek(!isOpen);

  const toggle = () => {
    onOpenChange(!isOpen);
    saveSidebarChoiceOverTheProvider(!isOpen);
  };

  return (
    <SidebarProvider
      open={isOpen || peek.isPeeking}
      onOpenChange={toggle}
      className={cn(
        "h-svh !min-h-0 overflow-hidden",
        "[&_[data-slot=sidebar-container]]:duration-100 [&_[data-slot=sidebar-container]]:ease-out",
        "[&_[data-slot=sidebar-gap]]:duration-100 [&_[data-slot=sidebar-gap]]:ease-out",
        !isOpen && "[&_[data-slot=sidebar-gap]]:w-(--sidebar-width-icon)!",
      )}
    >
      <AppSidebar peek={peek} />
      {children}
    </SidebarProvider>
  );
}
