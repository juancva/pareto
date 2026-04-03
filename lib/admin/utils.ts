/**
 * Shared display helpers for admin portal components.
 */

/** Maps audit action suffix to Badge variant. */
export function getActionVariant(action: string): "secondary" | "destructive" {
  if (action.endsWith(".deleted") || action.endsWith(".deactivated")) return "destructive";
  return "secondary";
}

/** Maps user role to Badge variant. Admin = highlighted, others = neutral. */
export function getRoleBadgeVariant(role: string): "default" | "secondary" {
  return role === "admin" ? "default" : "secondary";
}

/** Maps active status to Badge variant. Deactivated = highlighted, active = neutral. */
export function getStatusBadgeVariant(isActive: boolean): "outline" | "destructive" {
  return isActive ? "outline" : "destructive";
}
