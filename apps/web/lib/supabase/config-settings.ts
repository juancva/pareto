const NAME = String.raw`(?:[\w-]+|"[^"]*"|'[^']*')`;
const KEY = String.raw`(${NAME}(?:\s*\.\s*${NAME})*)`;
const TABLE = new RegExp(String.raw`^\[\[?\s*${KEY}\s*\]\]?\s*(?:#.*)?$`);
const SETTING = new RegExp(String.raw`^${KEY}\s*=\s*(.*)$`);

const withoutQuotes = (key: string) => key.replace(/["'\s]/g, "");

export function settingsOf(toml: string): Map<string, string> {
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
