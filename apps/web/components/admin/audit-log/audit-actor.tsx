import type { AuditLogEntry } from "@repo/hooks";
import type { Person } from "@repo/utils";

import { PersonName } from "@/components/person-cell";

export function auditActor(entry: AuditLogEntry): Person | null {
  const { actorPublicId, actorEmail, actorFirstName, actorLastName } = entry;
  if (!actorPublicId) return null;
  return actorEmail
    ? { email: actorEmail, firstName: actorFirstName, lastName: actorLastName }
    : { email: actorPublicId, firstName: "Deleted user", lastName: null };
}

export function AuditActor({ entry }: { entry: AuditLogEntry }) {
  const actor = auditActor(entry);
  if (!actor) return <span className="text-muted-foreground text-sm italic">System</span>;
  return <PersonName person={actor} />;
}
