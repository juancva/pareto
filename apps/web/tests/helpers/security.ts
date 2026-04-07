/**
 * Security test helpers: payloads for SQL injection, XSS, and error leak detection.
 * Use in RPC and Edge Function tests to verify input sanitization.
 */

/** Common SQL injection payloads for testing RPC inputs. */
export const SQL_INJECTION_PAYLOADS = [
  "'; DROP TABLE profiles; --",
  "1 OR 1=1",
  "' UNION SELECT * FROM auth.users --",
  "1; SELECT pg_sleep(5) --",
  "' OR '1'='1",
  "admin'--",
  "\\'; DELETE FROM profiles WHERE ''='",
] as const;

/** Common XSS payloads for testing user-facing text fields. */
export const XSS_PAYLOADS = [
  '<script>alert("xss")</script>',
  "<img src=x onerror=alert(1)>",
  '"><svg onload=alert(1)>',
  "javascript:alert(1)",
  '<iframe src="javascript:alert(1)">',
  "{{constructor.constructor('return this')()}}", // template injection
] as const;

/** Path traversal payloads for testing file upload/storage inputs. */
export const PATH_TRAVERSAL_PAYLOADS = [
  "../../../etc/passwd",
  "..\\..\\..\\windows\\system32",
  "%2e%2e%2f%2e%2e%2f",
  "....//....//",
  "/dev/null",
] as const;

/**
 * Check an error response for sensitive data leaks.
 * Returns an array of findings (empty = safe).
 */
export function inspectErrorForLeaks(errorBody: unknown): string[] {
  const text = typeof errorBody === "string" ? errorBody : JSON.stringify(errorBody);
  const findings: string[] = [];

  // Stack traces
  if (/at\s+\w+\s+\(.*:\d+:\d+\)/.test(text)) {
    findings.push("Stack trace leaked in error response");
  }

  // Internal paths
  if (/\/home\/|\/var\/|\/usr\/|\/app\/|node_modules/.test(text)) {
    findings.push("Internal file path leaked in error response");
  }

  // SQL details
  if (/pg_catalog|pg_class|information_schema|SQLSTATE/.test(text)) {
    findings.push("PostgreSQL internals leaked in error response");
  }

  // PostgREST internals
  if (/PGRST\d{3}|"hint":\s*"/.test(text)) {
    findings.push("PostgREST error details leaked in error response");
  }

  // Connection strings
  if (/postgresql:\/\/|postgres:\/\/|supabase\.co\//.test(text)) {
    findings.push("Database connection string leaked in error response");
  }

  // Secrets patterns
  if (/eyJ[A-Za-z0-9_-]{10,}/.test(text)) {
    findings.push("JWT token leaked in error response");
  }

  return findings;
}
