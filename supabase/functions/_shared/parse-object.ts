import { isRecord } from "./is-record.ts";

export function parseObject(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw || "{}");
    return isRecord(value) && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}
