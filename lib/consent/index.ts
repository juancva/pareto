/**
 * Cookie consent utilities for GDPR/CCPA compliance.
 *
 * Consent is stored client-side in localStorage. This is sufficient for the
 * boilerplate template. Forks handling EU users where server-side proof of
 * consent is legally required should store the decision in the database with
 * a timestamp when the user is authenticated.
 *
 * Event bridge: the banner dispatches CONSENT_GRANTED_EVENT on window;
 * PostHogProvider listens for it to initialize analytics after late consent.
 */

const CONSENT_KEY = "cookie-consent";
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

/**
 * Persists consent decision to localStorage.
 * Returns true if saved successfully, false on failure (restricted browser, full storage).
 */
export function setConsentStatus(status: ConsentStatus): boolean {
  try {
    if (typeof window === "undefined") return false;
    localStorage.setItem(CONSENT_KEY, status);
    return true;
  } catch {
    return false;
  }
}
