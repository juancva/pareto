import { isIP } from "node:net";

/**
 * Extracts and validates the client IP from request headers.
 * Returns a valid IPv4/IPv6 string, or null when no valid IP is present.
 *
 * Why validation matters: x-forwarded-for is client-controllable. Passing an
 * unvalidated value to a Postgres `inet` column (record_consent) makes the
 * whole statement fail the cast and silently drop the write. Callers that store
 * the IP in a text column (audit logs) or use it as a rate-limit key still
 * benefit from rejecting spoofed garbage before it propagates.
 *
 * Node runtime only (uses node:net). Do not import from Edge (proxy.ts).
 */
export function getClientIp(headers: { get(name: string): string | null }): string | null {
  const candidate =
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    null;

  if (!candidate) return null;
  return isIP(candidate) !== 0 ? candidate : null;
}
