"use client";

import { cn } from "@blueprint/utils";
import { getInitials } from "@blueprint/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const SIZE_CLASSES = {
  sm: "size-8",
  md: "size-10",
  lg: "size-14",
} as const;

const TEXT_SIZE_CLASSES = {
  sm: "text-xs",
  md: "text-sm",
  lg: "text-base",
} as const;

interface UserAvatarProps {
  src?: string | null;
  firstName?: string;
  lastName?: string;
  email?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Displays a user avatar with automatic initials fallback.
 *
 * When src is null/undefined, bypasses Radix entirely and renders a plain <div>
 * with computed initials. This avoids the Radix AvatarFallback timing flash
 * that occurs even when no src is provided.
 */
export function UserAvatar({
  src,
  firstName,
  lastName,
  email,
  size = "md",
  className,
}: UserAvatarProps) {
  const sizeClass = SIZE_CLASSES[size];
  const textClass = TEXT_SIZE_CLASSES[size];
  const initials = getInitials(firstName, lastName, email);

  if (!src) {
    return (
      <div
        className={cn(
          "bg-muted text-foreground flex shrink-0 items-center justify-center rounded-full font-medium select-none",
          sizeClass,
          textClass,
          className,
        )}
        aria-label={`Avatar for ${firstName ?? email ?? "user"}`}
      >
        {initials}
      </div>
    );
  }

  return (
    <Avatar className={cn("shrink-0", sizeClass, className)}>
      <AvatarImage src={src} alt={`Avatar for ${firstName ?? email ?? "user"}`} />
      <AvatarFallback className={textClass}>{initials}</AvatarFallback>
    </Avatar>
  );
}
