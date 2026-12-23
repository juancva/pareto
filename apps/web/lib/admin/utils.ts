import type { AuditLogEntry } from "@repo/hooks";

export function getActionVariant(
  action: string,
): "secondary" | "success" | "destructive" | "warning" {
  if (["signup", "user.signup", "profile.created", "user.reactivated"].includes(action)) {
    return "success";
  }
  if (["user.deactivated", "user.deleted"].includes(action)) return "destructive";
  if (["user.role_changed"].includes(action)) return "warning";
  return "secondary";
}

export function describeAuditActor({
  userId,
  userFirstName,
  userLastName,
  userEmail,
}: AuditLogEntry): { name: string; detail: string | null } {
  if (!userEmail) return { name: "Deleted user", detail: userId };
  const fullName = [userFirstName, userLastName].filter(Boolean).join(" ");
  return { name: fullName || "Unknown", detail: userEmail };
}

export function getRoleBadgeVariant(role: string): "default" | "secondary" {
  return role === "admin" ? "default" : "secondary";
}

export function getStatusBadgeVariant(isActive: boolean): "outline" | "destructive" {
  return isActive ? "outline" : "destructive";
}
