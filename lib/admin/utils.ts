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
