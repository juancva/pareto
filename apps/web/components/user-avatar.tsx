"use client";

import { cn, getInitials, type Person } from "@repo/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const SIZE_CLASSES = {
  sm: "size-8",
  lg: "size-14",
} as const;

const TEXT_SIZE_CLASSES = {
  sm: "text-xs",
  lg: "text-base",
} as const;

export interface PersonWithAvatar extends Person {
  avatarUrl: string | null;
}

interface UserAvatarProps {
  person: PersonWithAvatar;
  size: "sm" | "lg";
}

export function UserAvatar({ person, size }: UserAvatarProps) {
  const sizeClass = SIZE_CLASSES[size];
  const textClass = TEXT_SIZE_CLASSES[size];
  const initials = getInitials(person);

  if (!person.avatarUrl) {
    return (
      <div
        className={cn(
          "bg-muted text-foreground flex shrink-0 items-center justify-center rounded-full font-medium select-none",
          sizeClass,
          textClass,
        )}
        aria-hidden="true"
      >
        {initials}
      </div>
    );
  }

  return (
    <Avatar aria-hidden="true" className={cn("shrink-0", sizeClass)}>
      <AvatarImage src={person.avatarUrl} alt="" />
      <AvatarFallback className={textClass}>{initials}</AvatarFallback>
    </Avatar>
  );
}
