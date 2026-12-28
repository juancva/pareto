import type { AuditLogEntry } from "@repo/hooks";

export function describeAuditActor({
  userPublicId,
  userFirstName,
  userLastName,
  userEmail,
}: AuditLogEntry): { name: string; detail: string | null } {
  if (!userEmail) {
    return { name: "Deleted user", detail: userPublicId };
  }
  const fullName = [userFirstName, userLastName].filter(Boolean).join(" ");
  return { name: fullName || "Unknown", detail: userEmail };
}

export function getRoleBadgeVariant(role: string): "default" | "secondary" {
  return role === "admin" ? "default" : "secondary";
}

export function getStatusBadgeVariant(isActive: boolean): "outline" | "destructive" {
  return isActive ? "outline" : "destructive";
}
