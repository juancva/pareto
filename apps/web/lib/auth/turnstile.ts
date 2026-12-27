export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

interface TurnstileOptions {
  sitekey: string;
  appearance: "interaction-only";
  size: "flexible";
  theme: "light" | "dark";
  "response-field": boolean;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": (code: string) => void;
  "unsupported-callback": () => void;
  "before-interactive-callback": () => void;
}

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: TurnstileOptions) => string | undefined;
      remove: (widgetId: string) => void;
    };
  }
}

export function readTurnstileSiteKey(): string | null {
  return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null;
}
