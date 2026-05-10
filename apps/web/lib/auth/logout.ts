/** Best-effort logout. Swallows errors so callers always proceed to redirect.
 *  Failed revocations are logged server-side so that an attacker re-using a
 *  stolen refresh token after a "logout" leaves an audit trail (the cookie is
 *  gone but the token remains valid until expiry if signOut never reached the
 *  auth API). */
export async function performLogout(): Promise<void> {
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
}
