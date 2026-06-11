import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@repo/utils";
import type { Profile } from "@repo/hooks";

export interface NavUserBase {
  firstName: string | null;
  lastName: string | null;
  email: string;
  avatarUrl: string | null;
}

/** Single projection from the Profile DTO to the nav surfaces' base shape
 *  (NavUser, SiteHeader). Keeps the field mapping in one place. */
export function profileToNavUserBase(profile: Profile): NavUserBase {
  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    email: profile.email,
    avatarUrl: profile.avatarUrl,
  };
}

export function getDisplayName(user: NavUserBase) {
  return user.firstName && user.lastName
    ? `${user.firstName} ${user.lastName}`
    : (user.firstName ?? user.email);
}

interface NavUserProfileProps {
  user: NavUserBase;
  size?: "sm" | "md";
  className?: string;
  textClassName?: string;
}

export function NavUserProfile({
  user,
  size = "sm",
  className,
  textClassName,
}: NavUserProfileProps) {
  const displayName = getDisplayName(user);

  return (
    <div className={cn("flex items-center gap-2 text-left text-sm", className)}>
      <UserAvatar
        src={user.avatarUrl}
        firstName={user.firstName ?? undefined}
        lastName={user.lastName ?? undefined}
        email={user.email}
        size={size}
      />
      <div className={cn("grid min-w-0 flex-1 leading-tight", textClassName)}>
        <span className="truncate font-medium">{displayName}</span>
        <span className="text-muted-foreground truncate text-xs">{user.email}</span>
      </div>
    </div>
  );
}
