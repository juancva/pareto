import { settingsOf } from "../supabase/config-settings";

export function readLocalTools(supabaseConfig: string) {
  const settings = settingsOf(supabaseConfig);
  const addressOf = (table: string) => {
    const port = Number.parseInt(settings.get(`${table}.port`) ?? "", 10);
    if (port) return `http://127.0.0.1:${port}`;
    throw new Error(
      `supabase/config.toml needs a port in [${table}]: the dev toolbar links to it.`,
    );
  };
  return {
    DEV_TOOLBAR_EMAILS_URL: addressOf("local_smtp"),
    DEV_TOOLBAR_DATABASE_URL: addressOf("studio"),
  };
}
