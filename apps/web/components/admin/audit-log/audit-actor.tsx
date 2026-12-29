import type { AuditLogEntry } from "@repo/hooks";
import { personName } from "@repo/utils";

import { UserAvatar } from "@/components/user-avatar";

export function AuditActor({ entry }: { entry: AuditLogEntry }) {
  const { userId, userEmail: email, userFirstName: firstName, userLastName: lastName } = entry;
  if (!userId) return <span className="text-muted-foreground text-sm italic">System</span>;

  return (
    <div className="flex min-w-0 items-center gap-3">
      <UserAvatar
        src={entry.userAvatarUrl}
        firstName={firstName ?? undefined}
        lastName={lastName ?? undefined}
        email={email ?? undefined}
        size="sm"
        className="shrink-0"
      />
      <div className="flex min-w-0 flex-col wrap-anywhere">
        <span className="text-sm font-medium">
          {email ? personName({ firstName, lastName, email }) : "Deleted user"}
        </span>
        <span className="text-muted-foreground text-xs">{email ?? entry.userPublicId}</span>
      </div>
    </div>
  );
}
