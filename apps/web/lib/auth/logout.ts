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
      // WHY: the redirect must happen even when the network is down.
    }
  })();

  inFlightLogout = request;
  void request.finally(() => {
    inFlightLogout = null;
  });

  return request;
}
