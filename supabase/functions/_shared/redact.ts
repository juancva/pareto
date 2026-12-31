const REDACTED = "[REDACTED]";

const SECRET_VALUES = [
  /[^\s"<>]+@[^\s"<>]+/g,
  /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g,
  /\bsb_secret_[\w-]+/g,
  /(?<=\bbearer\s+)[^\s"<>,]+/gi,
  /(?<=\/[^\s?#"<>]*[?#])[^\s"<>]+/g,
  /(?<=\b(?:access_token|refresh_token|token_hash|token|code)=)[^\s&#"<>]+/gi,
  /(?<![0-9a-f])[0-9a-f]{56,64}(?![0-9a-f])/gi,
];

const SECRET_KEY = /passw|token|secret|authorization|bearer|cookie|otp|api_?key|(?:link|url)$/i;

function redactEntry(key: string, value: unknown): unknown {
  if (typeof value !== "string") return value;
  if (SECRET_KEY.test(key)) return REDACTED;
  return SECRET_VALUES.reduce((text, pattern) => text.replace(pattern, REDACTED), value);
}

export function redacted<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, redactEntry));
}
