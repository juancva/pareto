import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const REPO_ROOT = resolve(__dirname, "../../../..");

export interface Ports {
  api: number;
  inspector: number;
  app: number;
}

export const TEMPLATE_PORTS: Ports = { api: 54321, inspector: 8083, app: 3000 };

function portsOf(config: string): Ports {
  const read = (pattern: RegExp) => Number(pattern.exec(config)?.[1]);
  const ports = {
    api: read(/^\[api\]\n[^[]*?^port = (\d+)/m),
    inspector: read(/^inspector_port = (\d+)/m),
    app: read(/^site_url = "http:\/\/[\w.]+:(\d+)/m),
  };
  if (Object.values(ports).some(Number.isNaN)) throw new Error("config.toml lacks a base port");
  return ports;
}

export function configWith(config: string, to: Ports, projectId = "pareto"): string {
  const from = portsOf(config);
  return config
    .replace(/^# WORKTREE_SLOT=.*\n/, "")
    .replace(/^project_id = ".*"/m, `project_id = "${projectId}"`)
    .replace(/\b\d+\b/g, (digits) => {
      const position = Number(digits) - from.api;
      return position >= -1 && position <= 8 ? String(to.api + position) : digits;
    })
    .replace(/^inspector_port = \d+/m, `inspector_port = ${to.inspector}`)
    .replaceAll(`:${from.app}`, `:${to.app}`);
}

export function configOfSlot(config: string, slot: number, projectId = "pareto"): string {
  const { api, inspector, app } = portsOf(config);
  const ports = { api: api + slot * 10, inspector: inspector + slot * 10, app: app + slot };
  return `# WORKTREE_SLOT=${slot} (managed)\n${configWith(config, ports, `${projectId}-${slot}`)}`;
}

export function envExampleWith(env: string, to: Ports): string {
  return env
    .replace(/^(NEXT_PUBLIC_SITE_URL|ALLOWED_ORIGINS)=(\S+):\d+/gm, `$1=$2:${to.app}`)
    .replace(/^((?:NEXT_PUBLIC_)?SUPABASE_URL)=(\S+):\d+/gm, `$1=$2:${to.api}`);
}

export function exampleLinesThatDisagree(config: string, env: string): string[] {
  const own = portsOf(config);
  const slot = Number(/^# WORKTREE_SLOT=(\d)/.exec(config)?.[1] ?? 0);
  const committed = { ...own, api: own.api - slot * 10, app: own.app - slot };
  const expected = envExampleWith(env, committed).split("\n");
  return env.split("\n").filter((line, index) => line !== expected[index]);
}

export const readCheckout = (file: string) => readFileSync(resolve(REPO_ROOT, file), "utf8");

export const REMOTES = `
[remotes.production]
project_id = "abcdefghijklmnopqrst"

[remotes.production.auth]
site_url = "https://app.example.com"
additional_redirect_urls = ["https://app.example.com/**"]
`;
