export function getActionVariant(
  action: string,
): "secondary" | "success" | "destructive" | "warning" {
  if (["user.signup", "profile.created", "user.reactivated"].includes(action)) return "success";
  if (["user.deactivated", "user.deleted"].includes(action)) return "destructive";
  if (["user.role_changed"].includes(action)) return "warning";
  return "secondary";
}

export function getRoleBadgeVariant(role: string): "default" | "secondary" {
  return role === "admin" ? "default" : "secondary";
}

export function getStatusBadgeVariant(isActive: boolean): "outline" | "destructive" {
  return isActive ? "outline" : "destructive";
}
