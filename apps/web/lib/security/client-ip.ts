import { isIP } from "node:net";

export function getClientIp(headers: { get(name: string): string | null }): string | null {
  const candidates = [
    headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    headers.get("x-real-ip")?.trim(),
  ];

  for (const candidate of candidates) {
    if (candidate && !candidate.includes("%") && isIP(candidate) !== 0) {
      return candidate;
    }
  }

  return null;
}
