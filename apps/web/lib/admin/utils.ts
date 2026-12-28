import type { AuditLogEntry } from "@repo/hooks";
import { formatPublicId, type PublicIdOutput } from "@repo/utils";

export function describeAuditActor(
  { userId, userPublicId, userFirstName, userLastName, userEmail }: AuditLogEntry,
  output: PublicIdOutput,
): { name: string; detail: string | null } {
  if (!userEmail) {
    return {
      name: "Deleted user",
      detail: userId && formatPublicId("user", { id: userId, publicId: userPublicId }, output),
    };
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
