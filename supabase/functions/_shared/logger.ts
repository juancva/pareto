type LogLevel = "info" | "warn" | "error";

interface LogEntry {
  level: LogLevel;
  source: string;
  message: string;
  context?: Record<string, unknown>;
  timestamp: string;
}

const EMAIL_ADDRESS = /[^\s"<>]+@[^\s"<>]+/g;

const hideAddresses = (_key: string, value: unknown) =>
  typeof value === "string" ? value.replace(EMAIL_ADDRESS, "[REDACTED]") : value;

export function withoutAddresses<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, hideAddresses));
}

function log(level: LogLevel, source: string, message: string, context?: Record<string, unknown>) {
  const entry: LogEntry = {
    level,
    source,
    message,
    timestamp: new Date().toISOString(),
    ...(context && { context }),
  };
  const output = JSON.stringify(entry, hideAddresses);
  if (level === "error") console.error(output);
  else if (level === "warn") console.warn(output);
  else console.log(output);
}

export const logger = {
  info: (source: string, message: string, context?: Record<string, unknown>) =>
    log("info", source, message, context),
  warn: (source: string, message: string, context?: Record<string, unknown>) =>
    log("warn", source, message, context),
  error: (source: string, message: string, context?: Record<string, unknown>) =>
    log("error", source, message, context),
};
