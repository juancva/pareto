/**
 * Shared display helpers for admin portal components.
 */

/** Maps audit action to a semantic Badge variant.
 * Color = exception (destructive, warning, success); neutral = expected state.
 * Action values come from AUDIT_ACTIONS in lib/audit/types.ts. */
export function getActionVariant(
  action: string,
): "secondary" | "success" | "destructive" | "warning" {
  if (["user.signup", "profile.created", "user.reactivated"].includes(action)) return "success";
  if (["user.deactivated", "user.deleted"].includes(action)) return "destructive";
  if (["user.role_changed"].includes(action)) return "warning";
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
