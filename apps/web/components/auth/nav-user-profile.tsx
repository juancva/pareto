import { UserAvatar } from "@/components/user-avatar";
import { cn, personName } from "@repo/utils";

export interface NavUserBase {
  firstName: string | null;
  lastName: string | null;
  email: string;
  avatarUrl: string | null;
}

interface NavUserProfileProps {
  user: NavUserBase;
  className?: string;
}

export function NavUserProfile({ user, className }: NavUserProfileProps) {
  const displayName = personName(user);

  return (
    <div className={cn("flex items-center gap-2 text-left text-sm", className)}>
      <div aria-hidden="true" className="shrink-0">
        <UserAvatar
          src={user.avatarUrl}
          firstName={user.firstName}
          lastName={user.lastName}
          email={user.email}
          size="sm"
        />
      </div>
      <div className="grid min-w-0 flex-1 leading-tight">
        <span className="truncate font-medium">{displayName}</span>
        {displayName !== user.email && (
          <span className="text-muted-foreground truncate text-xs">{user.email}</span>
        )}
      </div>
    </div>
  );
}
