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

// Matches transient daemon failures that are safe to retry (not logic errors).
const TRANSIENT_DAEMON_RE = /Connection refused|daemon may be busy|daemon.*unresponsive/i;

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

  // Retry up to 2 extra times on transient daemon connection errors.
  // The daemon can be momentarily unresponsive between commands; a short
  // backoff is enough to recover without masking real failures.
  const backoffs = [500, 1000];
  let lastResult: RunResult | undefined;
  for (let attempt = 0; attempt <= backoffs.length; attempt++) {
    lastResult = await runCommand(fullArgs, timeoutMs);
    if (lastResult.exitCode === 0) return lastResult.stdout.trim();
    const isTransient = TRANSIENT_DAEMON_RE.test(lastResult.stderr);
    if (!isTransient || attempt === backoffs.length) break;
    await new Promise((r) => setTimeout(r, backoffs[attempt]));
  }
  const result = lastResult!;
  throw new Error(
    `agent-browser ${args.join(" ")} exited ${result.exitCode}\n` +
      `stderr: ${result.stderr.trim()}\nstdout: ${result.stdout.trim()}`,
  );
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

/**
 * Fill a form field using agent-browser's native `fill` command.
 * Unlike evalJs value-injection, this triggers real React onChange events
 * that React Hook Form registers correctly.
 */
export async function fill(selector: string, text: string, opts?: RunOptions): Promise<void> {
  await run(["fill", selector, text], opts);
}

/** Click an element. */
export async function click(selector: string, opts?: RunOptions): Promise<void> {
  await run(["click", selector], opts);
}

/** Check a checkbox or radio input. */
export async function check(selector: string, opts?: RunOptions): Promise<void> {
  await run(["check", selector], opts);
}

/**
 * Wait for an element to appear in the DOM.
 *
 * Use this instead of a fixed `wait <ms>` after navigation to pages that
 * Next.js lazy-compiles on first hit (dev mode). The default 20 s absorbs
 * the compilation delay without making tests flaky on fast machines.
 */
export async function waitForSelector(
  selector: string,
  timeoutMs = 20_000,
  opts?: RunOptions,
): Promise<void> {
  await run(["wait", selector], { ...opts, timeoutMs });
}

/**
 * Returns true when the element matching `selector` is currently visible.
 * Useful for conditional interactions (e.g., the consent checkbox that only
 * renders when NEXT_PUBLIC_TERMS_VERSION is set).
 */
export async function isVisible(selector: string, opts?: RunOptions): Promise<boolean> {
  const out = await run(["is", "visible", selector], opts);
  return out.trim().toLowerCase() === "true";
}

/**
 * Returns the number of elements matching `selector`.
 * Returns 0 (not an error) when no elements are found.
 */
export async function getCount(selector: string, opts?: RunOptions): Promise<number> {
  const out = await run(["get", "count", selector], opts);
  const n = parseInt(out.trim(), 10);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * Poll the current location until it contains `substring` or the timeout elapses.
 * Use after navigations that trigger a redirect CHAIN: the confirmation link
 * goes GoTrue verify -> /callback -> exchangeCodeForSession -> dashboard, which
 * a fixed `waitNetworkIdle` reads too early (false negative). Returns the final
 * location string so the caller can assert on it.
 */
export async function waitForUrlContains(
  substring: string,
  timeoutMs = 15_000,
  intervalMs = 400,
  opts?: RunOptions,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  let last = "";
  while (Date.now() < deadline) {
    last = await evalJs("location.pathname + location.search", opts);
    if (last.includes(substring)) return last;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(
    `waitForUrlContains: location never contained "${substring}" within ${timeoutMs}ms (last seen: "${last}")`,
  );
}
