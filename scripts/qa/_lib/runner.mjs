// Shared QA flow runner. Uses execFileSync (no shell) to avoid injection.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

let CURRENT_SESSION = "qa-default";

export function setSession(name) {
  CURRENT_SESSION = name;
}

// Invoke agent-browser CLI with argv array; throws on non-zero exit.
// Uses --session (daemon-scoped) not --session-name (file-persisted) so that
// all commands in one Node process share the same running Chrome instance.
export function ab(args, opts = {}) {
  const finalArgs = ["--session", CURRENT_SESSION, ...args];
  return execFileSync("agent-browser", finalArgs, { stdio: "pipe", ...opts }).toString();
}

export function shot(runDir, name) {
  try {
    ab(["screenshot", `${runDir}/${name}.png`]);
  } catch (e) {
    // Screenshots are best-effort; don't fail the step on CDP timeouts
    console.warn(`[shot] ${name} skipped: ${e.message.split("\n")[1] || e.message.slice(0, 80)}`);
  }
}

export async function runFlow({ flow, runDir, sessionName }, body) {
  setSession(sessionName || `qa-${flow}`);
  mkdirSync(runDir, { recursive: true });

  const results = { flow, ts: Date.now(), steps: [], status: "pass", errors: [] };

  async function step(name, fn) {
    const t0 = Date.now();
    try {
      await fn();
      results.steps.push({ name, status: "pass", ms: Date.now() - t0 });
    } catch (e) {
      results.steps.push({ name, status: "fail", ms: Date.now() - t0, error: e.message });
      results.status = "fail";
      results.errors.push({ step: name, error: e.message, stack: e.stack });
      throw e;
    }
  }

  try {
    await body({ step });
  } catch {
    // already captured
  } finally {
    // capture browser console + errors at end
    try {
      results.console = ab(["console"]).slice(0, 4000);
      results.pageErrors = ab(["errors"]).slice(0, 2000);
    } catch {}
    try {
      ab(["close"]);
    } catch {}
    writeFileSync(`${runDir}/result.json`, JSON.stringify(results, null, 2));
    console.log(
      `[${flow}] status=${results.status} steps=${results.steps.length} fails=${results.steps.filter((s) => s.status === "fail").length}`,
    );
  }
  return results;
}
