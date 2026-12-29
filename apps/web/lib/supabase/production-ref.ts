const NAME = String.raw`(?:[\w-]+|"[^"]*"|'[^']*')`;
const KEY = String.raw`(${NAME}(?:\s*\.\s*${NAME})*)`;
const TABLE = new RegExp(String.raw`^\[\[?\s*${KEY}\s*\]\]?\s*(?:#.*)?$`);
const SETTING = new RegExp(String.raw`^${KEY}\s*=\s*(.*)$`);
const DECLARES_PRODUCTION = /^remotes(?:$|\.production(?:$|\.))/;
const PLACEHOLDER = /^(["'])<FILL_IN\w*>\1/;
const PROJECT_REF = /^(["'])([a-z0-9]+)\1\s*(?:#.*)?$/i;

const withoutQuotes = (key: string) => key.replace(/["'\s]/g, "");

function settingsOf(toml: string): Map<string, string> {
  const settings = new Map<string, string>();
  let table = "";
  for (const line of toml.split("\n").map((text) => text.trim())) {
    const tableName = TABLE.exec(line)?.[1];
    const [, name, value = ""] = SETTING.exec(line) ?? [];
    if (tableName) {
      table = `${withoutQuotes(tableName)}.`;
      settings.set(table, "");
    } else if (name) {
      settings.set(table + withoutQuotes(name), value);
    }
  }
  return settings;
}

export function readProductionRef(supabaseConfig: string): string | null {
  const settings = settingsOf(supabaseConfig);
  if (![...settings.keys()].some((key) => DECLARES_PRODUCTION.test(key))) return null;

  const projectId = settings.get("remotes.production.project_id") ?? "";
  if (PLACEHOLDER.test(projectId)) return null;

  const ref = PROJECT_REF.exec(projectId)?.[2];
  if (ref) return ref.toLowerCase();
  throw new Error(
    'supabase/config.toml declares production, but this build cannot read the project_id of [remotes.production], so it cannot tell whether the preview uses that database. Write it in that block as project_id = "<ref>".',
  );
}
