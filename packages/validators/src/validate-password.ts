export const PASSWORD_RULES = [
  { label: "At least 8 characters", regex: /.{8,}/ },
  { label: "Uppercase letter", regex: /[A-Z]/ },
  { label: "Lowercase letter", regex: /[a-z]/ },
  { label: "Number", regex: /[0-9]/ },
] as const;
