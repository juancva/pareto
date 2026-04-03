/**
 * Shared display helpers for admin portal components.
 */

/** Maps audit action suffix to Badge variant. */
export function getActionVariant(action: string): "secondary" | "destructive" {
  if (action.endsWith(".deleted") || action.endsWith(".deactivated")) return "destructive";
  return "secondary";
}
