export const EMAIL_KEYS = ["email"] as const;

export const SENSITIVE_KEYS = [
  "passw",
  "passcode",
  "pin_code",
  "mfa_code",
  "token",
  "secret",
  "_key",
  "crypt",
  "salt",
  "certificate",
  "otp",
  "authorization",
  "bearer",
  "cookie",
  "security_answer",
  "ssn",
  "national_id",
  "tax_id",
  "dob",
  "birthdate",
  "birth_date",
  "phone",
  "address",
  "street",
  "postal",
  "zipcode",
  "iban",
  "swift",
  "account_number",
  "routing",
  "cvv",
  "cvc",
  "credit_card",
  "card_number",
] as const;

export function keyMatches(key: string, patterns: readonly string[]): boolean {
  const lower = key.toLowerCase();
  return patterns.some((p) => lower.includes(p));
}
