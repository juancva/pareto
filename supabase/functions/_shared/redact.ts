const REDACTED = "[REDACTED]";

const SECRET_WORD = "passw|token|secret|authorization|bearer|cookie|otp|api_?key";
const SECRET_KEY = new RegExp(`${SECRET_WORD}|(?:link|url)$`, "i");
const SECRET_FIELD_IN_TEXT = new RegExp(
  String.raw`(?<="(?:[^"]*(?:${SECRET_WORD})[^"]*|[^"]*(?:link|url))"\s*:\s*)(?!null\b)(?:"(?:[^"\\]|\\.)*"?|[^\s",{}[\]]+)`,
  "gi",
);

const SECRET_VALUES = [
  SECRET_FIELD_IN_TEXT,
  /[^\s"<>]+@[^\s"<>]+/g,
  /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g,
  /\bsb_secret_[\w-]+/g,
  /(?<=\bbearer\s+)[^\s"<>,]+/gi,
  /(?<=\/[^\s?#"<>]*[?#])[^\s"<>]+/g,
  /(?<=\b(?:access_token|refresh_token|token_hash|token|code)=)[^\s&#"<>]+/gi,
  /(?:(?<![0-9a-f])|(?<=%[0-9a-f]{2}))[0-9a-f]{56,64}(?![0-9a-f])/gi,
];

function parseJsonText(text: string): unknown {
  if (!/^\s*[{[]/.test(text)) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function redactEntry(key: string, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (SECRET_KEY.test(key)) return REDACTED;
  if (typeof value !== "string") return value;
  const parsed = parseJsonText(value);
  if (parsed !== undefined) return JSON.stringify(redacted(parsed));
  return SECRET_VALUES.reduce((text, pattern) => text.replace(pattern, REDACTED), value);
}

export function redacted<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, redactEntry));
}
