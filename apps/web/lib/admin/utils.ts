import type { AuditLogEntry } from "@repo/hooks";
import { formatPublicId, parsePublicId } from "@repo/utils";

export function describeAuditActor({
  userId,
  userFirstName,
  userLastName,
  userEmail,
}: AuditLogEntry): { name: string; detail: string | null } {
  if (!userEmail) {
    const id = userId && parsePublicId("user", userId);
    return { name: "Deleted user", detail: id ? formatPublicId("user", id) : userId };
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
