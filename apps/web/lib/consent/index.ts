const CONSENT_KEY = "cookie-consent";
export const CONSENT_GRANTED_EVENT = "cookie-consent-granted";

export type ConsentStatus = "granted" | "denied";

export function getConsentStatus(): ConsentStatus | null {
  try {
    if (typeof window === "undefined") return null;
    const value = localStorage.getItem(CONSENT_KEY);
    if (value === "granted" || value === "denied") return value;
    return null;
  } catch {
    return null;
  }
}

export function setConsentStatus(status: ConsentStatus): boolean {
  try {
    if (typeof window === "undefined") return false;
    localStorage.setItem(CONSENT_KEY, status);
    return true;
  } catch {
    return false;
  }
}

export function subscribeToConsentChanges(
  callback: (status: ConsentStatus | null) => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  function handler(e: StorageEvent) {
    if (e.key !== null && e.key !== CONSENT_KEY) return;
    if (e.newValue === "granted" || e.newValue === "denied") {
      callback(e.newValue);
    } else {
      callback(null);
    }
  }
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}
