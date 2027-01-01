import { settingsOf } from "./config-settings.ts";

const DECLARES_PRODUCTION = /^remotes(?:$|\.production(?:$|\.))/;
const PLACEHOLDER = /^(["'])<FILL_IN\w*>\1/;
const PROJECT_REF = /^(["'])([a-z0-9]+)\1\s*(?:#.*)?$/i;

export function readProductionRef(supabaseConfig: string): string | null {
  const settings = settingsOf(supabaseConfig);
  if (![...settings.keys()].some((key) => DECLARES_PRODUCTION.test(key))) return null;

  const projectId = settings.get("remotes.production.project_id") ?? "";
  if (PLACEHOLDER.test(projectId)) return null;

  const ref = PROJECT_REF.exec(projectId)?.[2];
  if (ref) return ref.toLowerCase();
  throw new Error(
    'supabase/config.toml declares production, but this build cannot read the project_id of [remotes.production], so it cannot tell which database is the production one. Write it in that block as project_id = "<ref>".',
  );
}

export function namesProject(refOrAddress = "", ref: string): boolean {
  return refOrAddress.toLowerCase().includes(ref);
}
