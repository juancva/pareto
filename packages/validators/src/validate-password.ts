export const PASSWORD_RULES = [
  { label: "At least 8 characters", regex: /.{8,}/ },
  { label: "Uppercase letter", regex: /[A-Z]/ },
  { label: "Lowercase letter", regex: /[a-z]/ },
  { label: "Number", regex: /[0-9]/ },
] as const;

/**
 * Returns the label of the first failing rule, or null if all rules pass.
 *
 * Drives the visual strength checklist ONLY. It intentionally omits the
 * bcrypt 72-byte upper bound: that cap lives in `passwordSchema`
 * (password-schemas.ts, `.max(72)`), which is the gate actual submits run
 * through. Do not add a max-length rule here or the checklist and the schema
 * would diverge.
 */
export function validatePassword(password: string): string | null {
  const failedRule = PASSWORD_RULES.find((r) => !r.regex.test(password));
  return failedRule?.label ?? null;
}
