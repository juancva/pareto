"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { ConnectionProvider } from "@/components/connection-notice";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { fillsTheScreen } from "@/lib/routes";
import { useShortcutScope } from "@/lib/shortcuts";

interface AppFrameProps {
  isSidebarOpen: boolean;
  children: ReactNode;
}

export function AppFrame({ isSidebarOpen, children }: AppFrameProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(isSidebarOpen);
  useShortcutScope();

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
    <SidebarProvider
      open={isOpen}
      onOpenChange={setIsOpen}
      className="h-svh !min-h-0 overflow-hidden"
    >
      <AppSidebar />
      <SidebarInset className="overflow-hidden">
        <ConnectionProvider>
          <SiteHeader />
          <main
            id="main-content"
            className="min-w-0 flex-1 [scrollbar-gutter:stable] overflow-y-auto"
          >
            {children}
          </main>
        </ConnectionProvider>
      </SidebarInset>
    </SidebarProvider>
  );
}
