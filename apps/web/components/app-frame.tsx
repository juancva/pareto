"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { fillsTheScreen } from "@/lib/routes";

interface AppFrameProps {
  appName: string;
  isSidebarOpen: boolean;
  children: ReactNode;
}

export function AppFrame({ appName, isSidebarOpen, children }: AppFrameProps) {
  const pathname = usePathname();

  if (fillsTheScreen(pathname)) {
    return (
      <main id="main-content" className="h-svh overflow-y-auto">
        {children}
      </main>
    );
  }

  return (
    <SidebarProvider defaultOpen={isSidebarOpen} className="h-svh !min-h-0 overflow-hidden">
      <AppSidebar appName={appName} />
      <SidebarInset className="overflow-hidden">
        <SiteHeader />
        <main id="main-content" className="min-w-0 flex-1 overflow-y-auto">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
