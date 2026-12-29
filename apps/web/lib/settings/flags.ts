export const APP_NAME_KEY = "app_name";
export const AUTH_MAGIC_LINK_KEY = "auth_magic_link_enabled";
export const WELCOME_EMAIL_KEY = "email_welcome_enabled";

export function parseBooleanSetting(value: unknown): boolean {
  return typeof value === "boolean" ? value : true;
}
