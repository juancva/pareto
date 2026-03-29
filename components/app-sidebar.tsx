"use client";

import * as React from "react";
import Link from "next/link";
import { CommandIcon } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="data-[slot=sidebar-menu-button]:p-1.5!">
              <Link href="/portal">
                <CommandIcon className="size-5!" />
                <span className="text-base font-semibold">Blueprint</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>{/* Nav items added in 10F */}</SidebarContent>
      <SidebarFooter>{/* NavUser added in 10D */}</SidebarFooter>
    </Sidebar>
  );
}
