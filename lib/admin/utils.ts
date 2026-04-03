/**
 * Shared display helpers for admin portal components.
 */

/** Maps audit action suffix to Badge variant. All actions use the same neutral variant
 * — audit logs can have many action types, keeping them uniform avoids color noise. */
export function getActionVariant(_action: string): "secondary" {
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
