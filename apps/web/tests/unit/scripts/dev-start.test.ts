// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const REPO_ROOT = resolve(__dirname, "../../../../..");
const CONFIG = "supabase/config.toml";
const FUNCTIONS_ENV = "supabase/functions/.env";
const APP_ENV = "apps/web/.env.local";

const TEMPLATE = { api: 54321, inspector: 8083, app: 3000 };
const FORK = { api: 54341, inspector: 8103, app: 3002 };
type Ports = typeof TEMPLATE;

let sandbox: string;
let project: string;

const read = (file: string) => readFileSync(join(project, file), "utf8");
const write = (file: string, content: string) => {
  mkdirSync(dirname(join(sandbox, file)), { recursive: true });
  writeFileSync(join(sandbox, file), content);
};

function withPorts(config: string, ports: Ports): string {
  return config
    .replace(/\b5432(\d)\b/g, (_, digit) => String(ports.api - 1 + Number(digit)))
    .replace("8083", String(ports.inspector))
    .replaceAll(":3000", `:${ports.app}`);
}

function setup(ports: Ports, edit = (config: string) => config) {
  const config = readFileSync(join(REPO_ROOT, CONFIG), "utf8");
  write(`project/${CONFIG}`, edit(withPorts(config, ports)));
  for (const file of [
    "supabase/functions/.env.example",
    "apps/web/.env.example",
    "scripts/dev-start.sh",
    "scripts/local-ports.sh",
  ]) {
    mkdirSync(dirname(join(project, file)), { recursive: true });
    if (existsSync(join(REPO_ROOT, file))) {
      copyFileSync(join(REPO_ROOT, file), join(project, file));
    }
  }
}

function devStart(slot: number): string {
  const { DEV_PORT: _devPort, ...parentEnv } = process.env;
  return execFileSync("bash", ["scripts/dev-start.sh"], {
    cwd: project,
    env: {
      ...parentEnv,
      PATH: `${join(sandbox, "bin")}:${process.env.PATH}`,
      GIT_CEILING_DIRECTORIES: sandbox,
      SUPABASE_WORKTREE_SLOT: String(slot),
    },
    stdio: "pipe",
    encoding: "utf8",
  });
}

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "dev-start-"));
  project = join(sandbox, "project");
  const stubs = {
    docker:
      '[ "$1" = ps ] && sed -nE \'s/^project_id = "(.*)"/supabase_db_\\1/p\' supabase/config.toml',
    lsof: "",
    pnpm: 'if [ "$1" = --filter ]; then echo "next dev on $PORT"; else printf "PUBLISHABLE_KEY=a\\nSECRET_KEY=b\\nAPI_URL=c\\n"; fi',
  };
  for (const [command, body] of Object.entries(stubs)) {
    write(`bin/${command}`, `#!/bin/sh\n${body}\nexit 0\n`);
    chmodSync(join(sandbox, "bin", command), 0o755);
  }
});

afterEach(() => rmSync(sandbox, { recursive: true, force: true }));

describe.each([
  ["the template", TEMPLATE],
  ["a fork", FORK],
])("dev-start.sh in %s", (_name, base) => {
  it("moves every port of a worktree, the email hook and the app address included", () => {
    setup(base);
    const output = devStart(2);

    const shifted = { api: base.api + 20, inspector: base.inspector + 20, app: base.app + 2 };
    const expected = withPorts(readFileSync(join(REPO_ROOT, CONFIG), "utf8"), shifted).replace(
      'project_id = "pareto"',
      'project_id = "pareto-2"',
    );
    const [marker, ...config] = read(CONFIG).split("\n");
    expect(marker).toContain("WORKTREE_SLOT=2");
    expect(config.join("\n")).toBe(expected);
    expect(output).toContain(`next dev on ${shifted.app}`);
  });

  it("leaves the config of the main checkout alone", () => {
    setup(base);
    const before = read(CONFIG);
    expect(devStart(0)).toContain(`next dev on ${base.app}`);
    expect(read(CONFIG)).toBe(before);
  });

  it.each([0, 2])("gives the env files the app address in slot %i", (slot) => {
    setup(base);
    devStart(slot);
    const address = `http://localhost:${base.app + slot}`;
    expect(read(FUNCTIONS_ENV)).toContain(`\nNEXT_PUBLIC_SITE_URL=${address}\n`);
    expect(read(FUNCTIONS_ENV)).toContain(`\nALLOWED_ORIGINS=${address}\n`);
    expect(read(FUNCTIONS_ENV)).toContain(
      `\nLOCAL_API_URL=http://127.0.0.1:${base.api + slot * 10}\n`,
    );
    expect(read(APP_ENV)).toContain(`\nNEXT_PUBLIC_SITE_URL=${address}\n`);
  });
});

describe("dev-start.sh", () => {
  it("does not move the config twice", () => {
    setup(FORK);
    devStart(2);
    const once = read(CONFIG);
    devStart(2);
    expect(read(CONFIG)).toBe(once);
  });

  it("keeps the addresses a developer chose", () => {
    setup(FORK);
    const chosen =
      "NEXT_PUBLIC_SITE_URL=https://demo.example.com\n" +
      "ALLOWED_ORIGINS=http://localhost:9000,https://demo.example.com\n";
    write(`project/${FUNCTIONS_ENV}`, chosen);
    devStart(2);
    expect(read(FUNCTIONS_ENV)).toContain(chosen);
  });

  it("keeps the port of an external mail server", () => {
    const smtp = '\n[auth.email.smtp]\nhost = "smtp.example.com"\nport = 587\n';
    setup(FORK, (config) => config + smtp);
    devStart(2);
    expect(read(CONFIG)).toContain(smtp);
  });

  it("stops when a Supabase port sits in a section it does not know", () => {
    setup(FORK, (config) => `${config}\n[new_service]\nport = ${FORK.api + 7}\n`);
    const before = read(CONFIG);
    expect(() => devStart(2)).toThrow(/new_service|does not shift/);
    expect(read(CONFIG)).toBe(before);
  });

  it("stops on a worktree config whose email hook was left on another port", () => {
    setup(TEMPLATE, (config) =>
      `# WORKTREE_SLOT=2 (managed by scripts/dev-start.sh, do NOT commit)\n${config}`.replace(
        "port = 54321",
        "port = 54341",
      ),
    );
    expect(() => devStart(2)).toThrow(/not its API port/);
  });
});
