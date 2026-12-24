"use client";

import { MoreHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { AdminUser } from "@/lib/hooks/use-admin-users";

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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Row actions">
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => onAction("edit", user)}>Edit user</DropdownMenuItem>
        <ResetPasswordItem
          blockedBecause={resetBlockedBecause(user, currentUserId)}
          onSelect={() => onAction("reset-password", user)}
        />
        <DropdownMenuSeparator />
        {user.isActive ? (
          <DropdownMenuItem className="text-destructive" onSelect={() => onAction("status", user)}>
            Deactivate
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => onAction("status", user)}>Reactivate</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type ResetPasswordItemProps = { blockedBecause: string | null; onSelect: () => void };

function ResetPasswordItem({ blockedBecause, onSelect }: ResetPasswordItemProps) {
  if (!blockedBecause) {
    return <DropdownMenuItem onSelect={onSelect}>Reset password</DropdownMenuItem>;
  }
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="block">
            <DropdownMenuItem disabled aria-disabled="true" onSelect={(e) => e.preventDefault()}>
              Reset password
            </DropdownMenuItem>
          </span>
        </TooltipTrigger>
        <TooltipContent side="left">{blockedBecause}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
