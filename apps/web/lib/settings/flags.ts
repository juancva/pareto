/**
 * SSoT for public boolean app_settings flags read by the web app.
 *
 * The key string also appears in SQL (migration seed + update whitelist
 * comments); TypeScript consumers (server reads, admin UI, action schema)
 * MUST import from here so a rename only has two surfaces: SQL and this file.
 */
export const AUTH_MAGIC_LINK_KEY = "auth_magic_link_enabled";

/**
 * Fail-open parse for boolean app settings: a missing or malformed row keeps
 * the feature enabled (the template default) instead of silently removing it.
 * Shared by the login RSC read and the admin toggle so both surfaces can
 * never disagree on the fallback.
 */
export function parseBooleanSetting(value: unknown, fallback = true): boolean {
  return typeof value === "boolean" ? value : fallback;
}
