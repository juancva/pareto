export const SHOWN_TERMS_COOKIE = { name: "shown-terms", path: "/callback" } as const;

const TEN_MINUTES_IN_SECONDS = 600;

export function rememberShownTerms(
  shownVersions: string,
  protocol: string = window.location.protocol,
): void {
  const { name, path } = SHOWN_TERMS_COOKIE;
  const attributes = [
    `${name}=${encodeURIComponent(shownVersions)}`,
    `Path=${path}`,
    `Max-Age=${TEN_MINUTES_IN_SECONDS}`,
    "SameSite=Lax",
    ...(protocol === "https:" ? ["Secure"] : []),
  ];
  document.cookie = attributes.join("; ");
}
