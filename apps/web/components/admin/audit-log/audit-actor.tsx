import type { AuditLogEntry } from "@repo/hooks";
import type { Person } from "@repo/utils";

import { PersonName } from "@/components/person-cell";

export function auditActor(entry: AuditLogEntry): Person | null {
  const { userId, userPublicId, userEmail, userFirstName, userLastName } = entry;
  if (!userId) return null;
  return userEmail
    ? { email: userEmail, firstName: userFirstName, lastName: userLastName }
    : { email: userPublicId ?? "", firstName: "Deleted user", lastName: null };
}

export function AuditActor({ entry }: { entry: AuditLogEntry }) {
  const actor = auditActor(entry);
  if (!actor) return <span className="text-muted-foreground text-sm italic">System</span>;
  return <PersonName person={actor} />;
}
