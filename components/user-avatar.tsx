"use client";

import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const sizeClasses = {
  sm: "h-8 w-8 text-xs",
  default: "h-9 w-9 text-sm",
  lg: "h-11 w-11 text-base",
} as const;

interface UserAvatarProps {
  avatarUrl?: string | null;
  initials: string;
  displayName?: string;
  size?: "sm" | "default" | "lg";
  className?: string;
}

/**
 * Avatar with Radix fallback bug workaround (validated in production).
 * When no avatarUrl exists, renders a plain div instead of Avatar+AvatarFallback
 * to avoid Radix's incorrect fallback rendering.
 */
export function UserAvatar({
  avatarUrl,
  initials,
  displayName,
  size = "default",
  className,
}: UserAvatarProps) {
  if (!avatarUrl) {
    return (
      <div
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground select-none",
          sizeClasses[size],
          className,
        )}
        aria-label={displayName ?? initials}
      >
        {initials}
      </div>
    );
  }

  return (
    <Avatar key={avatarUrl} className={cn(sizeClasses[size], className)}>
      <AvatarImage src={avatarUrl} alt={displayName ?? initials} />
      <AvatarFallback>{initials}</AvatarFallback>
    </Avatar>
  );
}
