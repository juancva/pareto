"use client";

import { RowMenu } from "@/components/row-menu";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { AdminUser } from "@repo/hooks";

export type UserAction = "edit" | "reset-password" | "status";

type Props = {
  user: AdminUser;
  currentUserId: string;
  onAction: (action: UserAction, user: AdminUser) => void;
};

function resetBlockedBecause(user: AdminUser, currentUserId: string): string | null {
  if (!user.email) return "User has no email";
  if (user.id === currentUserId) return "Change your password from your account page";
  if (user.appRole === "admin") return "Cannot reset another admin's password";
  return null;
}

export function UserRowActions({ user, currentUserId, onAction }: Props) {
  return (
    <RowMenu about={user.email}>
      <DropdownMenuItem onSelect={() => onAction("edit", user)}>Edit user</DropdownMenuItem>
      <BlockableItem
        label="Reset password"
        blockedBecause={resetBlockedBecause(user, currentUserId)}
        onSelect={() => onAction("reset-password", user)}
      />
      <DropdownMenuSeparator />
      {user.isActive ? (
        <BlockableItem
          label="Deactivate"
          className="text-destructive"
          blockedBecause={user.id === currentUserId ? "You cannot deactivate yourself" : null}
          onSelect={() => onAction("status", user)}
        />
      ) : (
        <DropdownMenuItem onSelect={() => onAction("status", user)}>Reactivate</DropdownMenuItem>
      )}
    </RowMenu>
  );
}

type BlockableItemProps = {
  label: string;
  blockedBecause: string | null;
  onSelect: () => void;
  className?: string;
};

function BlockableItem({ label, blockedBecause, onSelect, className }: BlockableItemProps) {
  if (!blockedBecause) {
    return (
      <DropdownMenuItem className={className} onSelect={onSelect}>
        {label}
      </DropdownMenuItem>
    );
  }
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="block">
            <DropdownMenuItem disabled aria-disabled="true" onSelect={(e) => e.preventDefault()}>
              {label}
            </DropdownMenuItem>
          </span>
        </TooltipTrigger>
        <TooltipContent side="left">{blockedBecause}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
