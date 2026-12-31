import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { brand } from "./brand";
import { readProductionRef } from "./supabase/production-ref";

const TEMPLATE = { packageName: "pareto", appName: "Pareto", emailDomain: "@example.test" };
const PATH_OF_THE_TEMPLATE_LOGO = "M46.7305 4.50982L43.6252";
const HASH_OF_THE_TEMPLATE_IMAGES = {
  favicon: "2b8ad2d33455a8f736fc3a8ebf8f0bdea8848ad4c0db48a2833bd0f9cd775932",
  shareImage: "6ce0c03e746f3c2ebafb5b495e01231b6bcacde8a34da10af67460062f07fdd3",
  emailLogo: "07721ebde1a7d803f313ff95206d3570a3d889ebde13e2092dc665be1317078b",
};

function hasReadableProductionRef(supabaseConfig: string): boolean {
  try {
    return readProductionRef(supabaseConfig) !== null;
  } catch {
    return false;
  }
}

interface Setup {
  brand: Pick<typeof brand, "appName" | "supportEmail" | "emailLogoPath">;
  turnstileSiteKey: string | null;
}

export function findUnfinishedSetup(repoRoot: string, setup: Setup): string[] {
  const read = (file: string) => {
    const path = join(repoRoot, file);
    return existsSync(path) ? readFileSync(path) : "";
  };
  const isTemplateImage = (file: string, hash: string) =>
    createHash("sha256").update(read(file)).digest("hex") === hash;

  if (JSON.parse(read("package.json").toString()).name === TEMPLATE.packageName) return [];

  const { appName, supportEmail, emailLogoPath } = setup.brand;
  const emailLogo = join("apps/web/public", emailLogoPath);
  const brandFile = "supabase/functions/_shared/brand.ts";
  const checks: [isUnfinished: boolean, whatToChange: string][] = [
    [appName === TEMPLATE.appName, `The app name in ${brandFile}`],
    [
      supportEmail.toLowerCase().endsWith(TEMPLATE.emailDomain),
      `The support email in ${brandFile}: ${supportEmail} reaches nobody`,
    ],
    [
      read("apps/web/components/app-logo.tsx").includes(PATH_OF_THE_TEMPLATE_LOGO),
      "The logo in apps/web/components/app-logo.tsx",
    ],
    [
      isTemplateImage("apps/web/app/favicon.ico", HASH_OF_THE_TEMPLATE_IMAGES.favicon),
      "The favicon, apps/web/app/favicon.ico",
    ],
    [
      isTemplateImage("apps/web/app/opengraph-image.png", HASH_OF_THE_TEMPLATE_IMAGES.shareImage),
      "The share image, apps/web/app/opengraph-image.png",
    ],
    [
      isTemplateImage(emailLogo, HASH_OF_THE_TEMPLATE_IMAGES.emailLogo),
      `The email logo, ${emailLogo}`,
    ],
    [
      !hasReadableProductionRef(read("supabase/config.toml").toString()),
      'The [remotes.production] block of supabase/config.toml, with a line project_id = "<ref>": docs/fork-guide.md#production',
    ],
    [
      !setup.turnstileSiteKey,
      "NEXT_PUBLIC_TURNSTILE_SITE_KEY, in the Production variables of Vercel: docs/operations-sop/first-deploy-checklist.md#turnstile",
    ],
  ];
  return checks.filter(([isUnfinished]) => isUnfinished).map(([, whatToChange]) => whatToChange);
}
