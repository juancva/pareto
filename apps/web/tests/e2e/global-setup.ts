import { execFileSync } from "node:child_process";

const BIN = process.env.AGENT_BROWSER_BIN ?? "agent-browser";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

export async function setup(): Promise<void> {
  try {
    execFileSync(BIN, ["open", `${APP_URL}/login`], { timeout: 30_000, stdio: "ignore" });
    execFileSync(BIN, ["get", "url"], { timeout: 15_000, stdio: "ignore" });
  } catch {}
}
