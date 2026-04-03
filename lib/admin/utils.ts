/**
 * Shared display helpers for admin portal components.
 */

/** Maps audit action suffix to Badge variant. */
export function getActionVariant(
  action: string,
): "default" | "secondary" | "destructive" | "outline" {
  if (action.endsWith(".deleted") || action.endsWith(".deactivated")) return "destructive";
  if (action.endsWith(".updated") || action.endsWith(".changed")) return "outline";
  return "secondary";
}
