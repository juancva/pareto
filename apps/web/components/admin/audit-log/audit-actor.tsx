import type { AuditLogEntry } from "@repo/hooks";

import { PersonCell } from "@/components/person-cell";

export function AuditActor({ entry }: { entry: AuditLogEntry }) {
  const { userId, userPublicId, userEmail, userFirstName, userLastName, userAvatarUrl } = entry;
  if (!userId) return <span className="text-muted-foreground text-sm italic">System</span>;

  const person = userEmail
    ? { email: userEmail, firstName: userFirstName, lastName: userLastName }
    : { email: userPublicId ?? "", firstName: "Deleted user", lastName: null };
  return <PersonCell person={{ ...person, avatarUrl: userAvatarUrl }} />;
}
