/**
 * Structured logger for Deno Edge Functions.
 * Outputs JSON to stdout (captured by Supabase logging infrastructure).
 * Edge Functions cannot import lib/logging/ (Node runtime); this is the Deno equivalent.
 */

type LogLevel = "info" | "warn" | "error";

interface LogEntry {
  level: LogLevel;
  source: string;
  message: string;
  context?: Record<string, unknown>;
  timestamp: string;
}

function log(level: LogLevel, source: string, message: string, context?: Record<string, unknown>) {
  const entry: LogEntry = {
    level,
    source,
    message,
    timestamp: new Date().toISOString(),
    ...(context && { context }),
  };
  const output = JSON.stringify(entry);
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
