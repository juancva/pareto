"use client";

import type { AppRole } from "@repo/types";
import { cn } from "@repo/utils";
import { ChevronDownIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";
import { NavUserBase, NavUserProfile, getDisplayName } from "@/components/auth/nav-user-profile";
import { useNavMenuItems } from "@/lib/hooks/use-nav-menu-items";
import { NavUserDropdownItems } from "@/components/auth/nav-user-dropdown-items";

interface NavUserMenuProps {
  user: NavUserBase;
  role: AppRole;
  compact?: boolean;
}

export function NavUserMenu({ user, role, compact = false }: NavUserMenuProps) {
  const sections = useNavMenuItems(role);
  const displayName = getDisplayName(user);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "hover:bg-muted focus-visible:ring-ring inline-flex h-11 items-center justify-center gap-1.5 rounded-full pr-2 pl-1 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
            !compact && "lg:rounded-md lg:px-2",
          )}
          aria-label={`Open user menu for ${displayName}`}
        >
          <UserAvatar
            src={user.avatarUrl}
            firstName={user.firstName ?? undefined}
            lastName={user.lastName ?? undefined}
            email={user.email}
            size="sm"
          />
          {!compact && (
            <div className="hidden min-w-0 flex-1 text-left leading-tight lg:grid">
              <span className="truncate font-medium">{displayName}</span>
            </div>
          )}
          <ChevronDownIcon className="text-muted-foreground size-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
        align="end"
        sideOffset={4}
      >
        <DropdownMenuLabel className="p-0 font-normal">
          <NavUserProfile user={user} className="px-1 py-1.5" />
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <NavUserDropdownItems sections={sections} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
