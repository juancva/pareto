import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const SCRIPT = resolve(__dirname, "../../../../scripts/local-ports.sh");

export function setLocalAddresses(env: Record<string, string | undefined> = process.env): void {
  const output = execFileSync("bash", [SCRIPT], { encoding: "utf8" });
  for (const [, name, value] of output.matchAll(/^(\w+)=(.+)$/gm)) {
    if (name) env[name] ??= value;
  }
}
