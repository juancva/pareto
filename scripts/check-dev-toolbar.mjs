import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB_DIR = fileURLToPath(new URL("../apps/web", import.meta.url));
const BUILD_FOLDERS = [".next/static", ".next/server"];
const PANEL = "components/dev-toolbar/dev-toolbar.tsx";
const PANEL_TEXT = "Dev toolbar";

export function filesWithToolbar(webDir) {
  const hasPanelText = (file) => readFileSync(join(webDir, file)).includes(PANEL_TEXT);
  if (!hasPanelText(PANEL)) {
    throw new Error(`${PANEL} has no "${PANEL_TEXT}". Search the build for a text that it shows.`);
  }
  return BUILD_FOLDERS.flatMap((folder) =>
    readdirSync(join(webDir, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(webDir.length + 1)),
  ).filter(hasPanelText);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = filesWithToolbar(WEB_DIR);
  for (const file of files) console.error(`The production build has the dev toolbar in ${file}.`);
  if (files.length > 0) process.exit(1);
  console.log("The production build does not have the dev toolbar.");
}
