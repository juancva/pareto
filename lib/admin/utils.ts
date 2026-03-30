/**
 * Shared display helpers for admin portal components.
 */

/** Maps audit action suffix to Badge variant. */
export function getActionVariant(
  action: string,
): "default" | "secondary" | "destructive" | "warning" {
  if (action.endsWith(".created") || action.endsWith(".signup")) return "default";
  if (action.endsWith(".updated") || action.endsWith(".changed")) return "warning";
  if (action.endsWith(".deleted") || action.endsWith(".deactivated")) return "destructive";
  return "secondary";
}

/** Returns initials from first/last name, or "?" if both are null/empty. */
export function getInitials(firstName: string | null, lastName: string | null): string {
  const f = firstName?.charAt(0) ?? "";
  const l = lastName?.charAt(0) ?? "";
  return (f + l).toUpperCase() || "?";
}
