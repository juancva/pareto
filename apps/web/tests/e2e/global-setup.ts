/**
 * E2E global setup: warm the agent-browser daemon once before any spec runs.
 *
 * Why: a cold first command (daemon spawn + Chrome launch) races with the
 * spec's first `wait <selector>` and times out. Warming the daemon here makes
 * it ready so every spec connects to a live browser. Runs only when E2E=1
 * (wired conditionally in vitest.config.ts), so unit runs pay nothing.
 *
 * The e2e specs share this single browser, which is also why fileParallelism is
 * disabled for E2E: two specs driving one Chrome concurrently collide.
 */
import { execFileSync } from "node:child_process";

const BIN = process.env.AGENT_BROWSER_BIN ?? "agent-browser";
const APP_URL = process.env.APP_URL ?? "http://localhost:3000";

export async function setup(): Promise<void> {
  try {
    execFileSync(BIN, ["open", `${APP_URL}/login`], { timeout: 30_000, stdio: "ignore" });
    // A second cheap command confirms the daemon is fully ready to serve, not
    // just mid-spawn from the open above.
    execFileSync(BIN, ["get", "url"], { timeout: 15_000, stdio: "ignore" });
  } catch {
    // If warmup fails (e.g. agent-browser missing or app down), the specs will
    // surface a clearer error. Do not block the run from here.
  }
}
