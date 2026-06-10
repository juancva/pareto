/** Best-effort logout. Swallows errors so callers always proceed to redirect.
 *  Failed revocations are logged server-side so that an attacker re-using a
 *  stolen refresh token after a "logout" leaves an audit trail (the cookie is
 *  gone but the token remains valid until expiry if signOut never reached the
 *  auth API). */

/** In-flight request shared by concurrent callers. React Strict Mode
 *  double-invokes the /logout page effect in dev (mount -> cleanup -> remount)
 *  and the cleanup cannot abort an already-fired fetch, so without this gate a
 *  single logout POSTed twice and wrote two audit rows. Cleared on settle so a
 *  later logout (new session) issues a real request. */
let inFlightLogout: Promise<void> | null = null;

export function performLogout(): Promise<void> {
  if (inFlightLogout) return inFlightLogout;

  const request = (async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        keepalive: true,
      });
    } catch {
      // Network failure: redirect proceeds; server-side logging is unreachable
      // from the client in this branch by design.
    }
  })();

  // Assigned AFTER the IIFE so a synchronously-settling request (e.g. fetch
  // throwing in tests) cannot have its cleanup overwritten by this assignment.
  inFlightLogout = request;
  void request.finally(() => {
    inFlightLogout = null;
  });

  return request;
}
