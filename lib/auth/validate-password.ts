export const PASSWORD_RULES = [
  { label: "At least 8 characters", regex: /.{8,}/ },
  { label: "Uppercase letter", regex: /[A-Z]/ },
  { label: "Lowercase letter", regex: /[a-z]/ },
  { label: "Number", regex: /[0-9]/ },
] as const;

/** Returns an error message if the password doesn't meet policy, null if valid. */
export function validatePassword(password: string): string | null {
  const allMet = PASSWORD_RULES.every((rule) => rule.regex.test(password));
  if (!allMet) {
    return "Password must be at least 8 characters and include uppercase, lowercase, and a number";
  }
  return null;
}
