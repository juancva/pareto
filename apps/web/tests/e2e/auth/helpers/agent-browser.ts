/**
 * Thin wrapper around the agent-browser CLI (v0.22+) using Node's built-in
 * child_process so the suite adds zero new runtime deps.
 *
 * Each helper here is one shell call. Failures cite the exact command,
 * exit code, stderr, and stdout, which is what E2E debugging needs.
 */

import { spawn } from "node:child_process";

const BIN = process.env.AGENT_BROWSER_BIN ?? "agent-browser";
const DEFAULT_TIMEOUT_MS = Number(process.env.AGENT_BROWSER_TIMEOUT_MS ?? "15000");

interface RunOptions {
  stateFile?: string;
  timeoutMs?: number;
}

interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

function runCommand(args: string[], timeoutMs: number): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const proc = spawn(BIN, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      reject(new Error(`agent-browser timed out after ${timeoutMs}ms: ${BIN} ${args.join(" ")}`));
    }, timeoutMs);
    proc.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code ?? -1, stdout, stderr });
    });
  });
}

async function run(args: string[], opts: RunOptions = {}): Promise<string> {
  const fullArgs = [...args];
  if (opts.stateFile) fullArgs.unshift("--state", opts.stateFile);
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const result = await runCommand(fullArgs, timeoutMs);
  if (result.exitCode !== 0) {
    throw new Error(
      `agent-browser ${args.join(" ")} exited ${result.exitCode}\n` +
        `stderr: ${result.stderr.trim()}\nstdout: ${result.stdout.trim()}`,
    );
  }
  return result.stdout.trim();
}

export async function open(url: string, opts?: RunOptions): Promise<void> {
  await run(["open", url], opts);
}

export interface CookieSpec {
  name: string;
  value: string;
  domain: string;
  path?: string;
  sameSite?: "Strict" | "Lax" | "None";
  expires?: number;
}

/**
 * Persist a cookie in the active agent-browser session.
 *
 * Why not Playwright's `--state` JSON: agent-browser v0.22 ignores `--state`
 * when its persistent daemon is already attached (logs `--state ignored`).
 * `cookies set` writes to the live context, so this works whether or not a
 * daemon was already running. Pair this with `open <url>` to put the value
 * into effect before the next navigation.
 */
export async function setCookie(cookie: CookieSpec, opts?: RunOptions): Promise<void> {
  const args = ["cookies", "set", cookie.name, cookie.value, "--domain", cookie.domain];
  if (cookie.path) args.push("--path", cookie.path);
  if (cookie.sameSite) args.push("--sameSite", cookie.sameSite);
  if (typeof cookie.expires === "number") args.push("--expires", String(cookie.expires));
  await run(args, opts);
}

export async function waitNetworkIdle(opts?: RunOptions): Promise<void> {
  // agent-browser exposes `wait <ms-or-selector>`; a short settle delay is
  // enough for redirects to land. Longer waits are case-specific.
  await run(["wait", "500"], opts);
}

export async function evalJs(expression: string, opts?: RunOptions): Promise<string> {
  const raw = await run(["eval", expression], opts);
  // agent-browser serialises the evaluated expression via JSON.stringify
  // before printing, so string results round-trip as '"value"'. Strip that
  // outer JSON layer for ergonomics; if the value was not a string, hand
  // back the raw stdout so callers can JSON.parse themselves.
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "string" ? parsed : raw;
  } catch {
    return raw;
  }
}

export async function close(opts?: RunOptions): Promise<void> {
  await run(["close"], opts).catch(() => undefined);
}

/** Convenience: open a URL, settle, return current pathname + search. */
export async function navigateAndReadLocation(url: string, opts?: RunOptions): Promise<string> {
  await open(url, opts);
  await waitNetworkIdle(opts);
  return evalJs("location.pathname + location.search", opts);
}

/** Convenience: read document.cookie from the active page. */
export async function readDocumentCookie(opts?: RunOptions): Promise<string> {
  return evalJs("document.cookie", opts);
}
