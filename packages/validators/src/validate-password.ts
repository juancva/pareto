export const PASSWORD_RULES = [
  { label: "At least 8 characters", regex: /.{8,}/ },
  { label: "Uppercase letter", regex: /[A-Z]/ },
  { label: "Lowercase letter", regex: /[a-z]/ },
  { label: "Number", regex: /[0-9]/ },
] as const;

/** Returns the label of the first failing rule, or null if all rules pass. */
export function validatePassword(password: string): string | null {
  const failedRule = PASSWORD_RULES.find((r) => !r.regex.test(password));
  return failedRule?.label ?? null;
}
