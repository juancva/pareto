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
  // Validate each source independently and return the first that is a real IP.
  // A junk first hop in x-forwarded-for must NOT suppress a valid x-real-ip set
  // by the trusted proxy (validating only the first-chosen candidate would).
  const candidates = [
    headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    headers.get("x-real-ip")?.trim(),
  ];

  for (const candidate of candidates) {
    // Reject zone-id IPv6 (e.g. fe80::1%eth0): node:net isIP accepts it but the
    // Postgres inet column does not, which would re-introduce the silent
    // consent-write drop this validation exists to prevent.
    if (candidate && !candidate.includes("%") && isIP(candidate) !== 0) {
      return candidate;
    }
  }

  return null;
}
