import type { AuditLogEntry } from "@repo/hooks";

import { PersonName } from "@/components/person-cell";

export function AuditActor({ entry }: { entry: AuditLogEntry }) {
  const { userId, userPublicId, userEmail, userFirstName, userLastName } = entry;
  if (!userId) return <span className="text-muted-foreground text-sm italic">System</span>;

  const person = userEmail
    ? { email: userEmail, firstName: userFirstName, lastName: userLastName }
    : { email: userPublicId ?? "", firstName: "Deleted user", lastName: null };
  return <PersonName person={person} />;
}
