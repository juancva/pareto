import type { AdminUserActionError } from "@/lib/admin/server-actions";

const MESSAGES: Record<AdminUserActionError, string> = {
  forbidden: "You don't have permission to perform this action.",
  invalid_input: "Invalid input. Please check the form and try again.",
  cannot_modify_admin: "Cannot modify another admin's account.",
  email_exists: "This email is already in use.",
  invalid_email: "Please enter a valid email address.",
  conflict: "This record was changed by someone else. Reload and try again.",
  internal_error: "Something went wrong. Please try again.",
};

export function adminActionErrorMessage(code: AdminUserActionError): string {
  return MESSAGES[code] ?? "An unexpected error occurred. Please try again.";
}
