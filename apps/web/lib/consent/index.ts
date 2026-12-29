const CONSENT_KEY = "cookie-consent";
const CONSENT_CHANGED_EVENT = "cookie-consent-changed";
const PREFERENCES_OPENED_EVENT = "cookie-preferences-opened";

export type ConsentStatus = "granted" | "denied";

let hasUnsavedRefusal = false;

export function getConsentStatus(): ConsentStatus | null {
  if (hasUnsavedRefusal) return "denied";
  try {
    if (typeof window === "undefined") return null;
    const value = localStorage.getItem(CONSENT_KEY);
    if (value === "granted" || value === "denied") return value;
    return null;
  } catch {
    return null;
  }
}

export function setConsentStatus(status: ConsentStatus): void {
  try {
    localStorage.setItem(CONSENT_KEY, status);
    hasUnsavedRefusal = false;
  } catch {
    if (status === "denied") hasUnsavedRefusal = true;
  }
  window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
}

export function subscribeToConsentChanges(
  callback: (status: ConsentStatus | null) => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  const hearThisTab = () => callback(getConsentStatus());
  function hearOtherTabs(e: StorageEvent) {
    if (e.key !== null && e.key !== CONSENT_KEY) return;
    if (e.newValue === "granted" || e.newValue === "denied") {
      hasUnsavedRefusal = false;
      callback(e.newValue);
    } else {
      callback(null);
    }
  }
  window.addEventListener(CONSENT_CHANGED_EVENT, hearThisTab);
  window.addEventListener("storage", hearOtherTabs);
  return () => {
    window.removeEventListener(CONSENT_CHANGED_EVENT, hearThisTab);
    window.removeEventListener("storage", hearOtherTabs);
  };
}

export function openCookiePreferences(): void {
  window.dispatchEvent(new Event(PREFERENCES_OPENED_EVENT));
}

export function subscribeToPreferencesOpened(callback: () => void): () => void {
  window.addEventListener(PREFERENCES_OPENED_EVENT, callback);
  return () => window.removeEventListener(PREFERENCES_OPENED_EVENT, callback);
}
