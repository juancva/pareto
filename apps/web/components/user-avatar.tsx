"use client";

import { cn } from "@repo/utils";
import { getInitials } from "@repo/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const SIZE_CLASSES = {
  sm: "size-8",
  lg: "size-14",
} as const;

const TEXT_SIZE_CLASSES = {
  sm: "text-xs",
  lg: "text-base",
} as const;

interface UserAvatarProps {
  src: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string;
  size: "sm" | "lg";
  className?: string;
}

export function UserAvatar({ src, firstName, lastName, email, size, className }: UserAvatarProps) {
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
        aria-hidden="true"
      >
        {initials}
      </div>
    );
  }

  return (
    <Avatar aria-hidden="true" className={cn("shrink-0", sizeClass, className)}>
      <AvatarImage src={src} alt="" />
      <AvatarFallback className={textClass}>{initials}</AvatarFallback>
    </Avatar>
  );
}
