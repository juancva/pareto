/** Cookie consent utilities for GDPR/CCPA compliance. */

export const CONSENT_KEY = "blueprint-cookie-consent";
export const CONSENT_GRANTED_EVENT = "cookie-consent-granted";

export type ConsentStatus = "granted" | "denied";

/** Reads consent status from localStorage. Returns null if no decision stored. */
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

/** Persists consent decision to localStorage. Silent fail on error. */
export function setConsentStatus(status: ConsentStatus): void {
  try {
    if (typeof window === "undefined") return;
    localStorage.setItem(CONSENT_KEY, status);
  } catch {
    // Silent fail for restricted browsers or SSR
  }
}
