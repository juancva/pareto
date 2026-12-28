import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const REPO_ROOT = join(__dirname, "../../../../..");

export type Planted = { path: string; code: string };
type Report = { diagnostics: { code?: string; message: string; filename: string }[] };

export function lintPlanted(files: Planted[]): Map<string, string[]> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "planted-lint-")));
  try {
    copyFileSync(join(REPO_ROOT, "oxlint.config.mts"), join(root, "oxlint.config.mts"));
    cpSync(join(REPO_ROOT, "scripts/oxlint"), join(root, "scripts/oxlint"), { recursive: true });
    symlinkSync(join(REPO_ROOT, "node_modules"), join(root, "node_modules"));
    writeFileSync(
      join(root, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { strict: true, jsx: "preserve" } }),
    );
    for (const { path, code } of files) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), code);
    }

    const paths = files.map(({ path }) => path);
    const { stdout, stderr } = spawnSync(
      join(REPO_ROOT, "node_modules/.bin/oxlint"),
      ["--format=json", ...paths],
      { cwd: root, encoding: "utf8" },
    );
    if (!stdout.startsWith("{")) throw new Error(`Oxlint did not run: ${stdout}${stderr}`);

    const { diagnostics }: Report = JSON.parse(stdout);
    const broken = new Map(paths.map((path): [string, string[]] => [path, []]));
    for (const { code, message, filename } of diagnostics) {
      const rules = broken.get(filename);
      if (!rules) throw new Error(`Oxlint reported outside the planted files: ${message}`);
      rules.push(code ?? message);
    }
    return broken;
  } finally {
    rmSync(root, { recursive: true });
  }
}

export function brokenRules(code: string, path: string): string[] {
  return lintPlanted([{ path, code }]).get(path) ?? [];
}
