export const AUTH_MAGIC_LINK_KEY = "auth_magic_link_enabled";

export function parseBooleanSetting(value: unknown, fallback = true): boolean {
  return typeof value === "boolean" ? value : fallback;
}
