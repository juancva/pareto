import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB_DIR = fileURLToPath(new URL("../apps/web", import.meta.url));
const BUILD_FOLDERS = [".next/static", ".next/server"];
const TEXT_OF_EACH_PART = {
  "components/dev-toolbar/dev-toolbar.tsx": "Dev toolbar",
  "components/dev-toolbar/device-frame.tsx": "Device view",
};

export function filesWithToolbar(webDir) {
  const read = (file) => readFileSync(join(webDir, file));
  for (const [part, text] of Object.entries(TEXT_OF_EACH_PART)) {
    if (!read(part).includes(text)) {
      throw new Error(`${part} has no "${text}". Search the build for a text that it shows.`);
    }
  }
  const hasPartOfToolbar = (file) => {
    const built = read(file);
    return Object.values(TEXT_OF_EACH_PART).some((text) => built.includes(text));
  };
  return BUILD_FOLDERS.flatMap((folder) =>
    readdirSync(join(webDir, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(webDir.length + 1)),
  ).filter(hasPartOfToolbar);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = filesWithToolbar(WEB_DIR);
  for (const file of files) console.error(`The production build has the dev toolbar in ${file}.`);
  if (files.length > 0) process.exit(1);
  console.log("The production build does not have the dev toolbar.");
}
