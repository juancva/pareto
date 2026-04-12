#!/usr/bin/env node
/**
 * Copies Supabase URL + publishable key from apps/web/.env.local into
 * apps/mobile/.env.local as EXPO_PUBLIC_* (Expo bundle requirement).
 *
 * Run after rotating web keys or cloning: `pnpm sync-env:mobile`
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const webEnvPath = path.join(root, "apps/web/.env.local");
const mobileEnvPath = path.join(root, "apps/mobile/.env.local");

function parseEnvFile(content) {
  const map = new Map();
  for (const line of content.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    map.set(t.slice(0, eq), t.slice(eq + 1).trim());
  }
  return map;
}

if (!fs.existsSync(webEnvPath)) {
  console.error(
    "sync-mobile-env: missing apps/web/.env.local — copy apps/web/.env.example there first.",
  );
  process.exit(1);
}

const web = parseEnvFile(fs.readFileSync(webEnvPath, "utf8"));
const url = web.get("NEXT_PUBLIC_SUPABASE_URL");
const pub = web.get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");

if (!url || !pub) {
  console.error(
    "sync-mobile-env: apps/web/.env.local must set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
  );
  process.exit(1);
}

const mobileBody = `# Synced from apps/web/.env.local by pnpm sync-env:mobile (re-run after changing web Supabase keys).
# Expo only bundles EXPO_PUBLIC_*.

EXPO_PUBLIC_SUPABASE_URL=${url}
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${pub}
`;

fs.writeFileSync(mobileEnvPath, mobileBody, "utf8");
console.log(`sync-mobile-env: wrote ${path.relative(root, mobileEnvPath)}`);
