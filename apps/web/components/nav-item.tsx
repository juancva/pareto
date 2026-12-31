import { useState, type ComponentType } from "react";
import Link from "next/link";

import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";

export interface NavLink {
  title: string;
  url: string;
  icon: ComponentType;
}

interface NavItemProps extends NavLink {
  isActive: boolean;
  onNavigate: () => void;
}

export function NavItem({ title, url, icon: Icon, isActive, onNavigate }: NavItemProps) {
  const [isLikelyNext, setIsLikelyNext] = useState(false);
  const loadAhead = () => setIsLikelyNext(true);

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={isActive}
        aria-current={isActive ? "page" : undefined}
        tooltip={title}
      >
        <Link
          href={url}
          prefetch={isLikelyNext || null}
          onPointerEnter={loadAhead}
          onFocus={loadAhead}
          onClick={onNavigate}
        >
          <Icon />
          <span>{title}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
