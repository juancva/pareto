import { spawn } from "node:child_process";

const BIN = process.env.AGENT_BROWSER_BIN ?? "agent-browser";
const DEFAULT_TIMEOUT_MS = Number(process.env.AGENT_BROWSER_TIMEOUT_MS ?? "15000");

const TRANSIENT_DAEMON_RE =
  /Connection refused|Failed to connect: No such file|daemon may be busy|daemon.*unresponsive/i;

interface RunOptions {
  session?: string;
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
  if (opts.session) fullArgs.unshift("--session", opts.session);
  if (opts.stateFile) fullArgs.unshift("--state", opts.stateFile);
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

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

export async function newTab(url: string, opts?: RunOptions): Promise<void> {
  await run(["tab", "new"], opts);
  await open(url, opts);
}

export async function switchTab(id: string, opts?: RunOptions): Promise<void> {
  await run(["tab", id], opts);
}

export interface CookieSpec {
  name: string;
  value: string;
  domain: string;
  path?: string;
  sameSite?: "Strict" | "Lax" | "None";
  expires?: number;
}

export async function setCookie(cookie: CookieSpec, opts?: RunOptions): Promise<void> {
  const args = ["cookies", "set", cookie.name, cookie.value, "--domain", cookie.domain];
  if (cookie.path) args.push("--path", cookie.path);
  if (cookie.sameSite) args.push("--sameSite", cookie.sameSite);
  if (typeof cookie.expires === "number") args.push("--expires", String(cookie.expires));
  await run(args, opts);
}

export async function waitNetworkIdle(opts?: RunOptions): Promise<void> {
  await run(["wait", "500"], opts);
}

export async function evalJs(expression: string, opts?: RunOptions): Promise<string> {
  const raw = await run(["eval", expression], opts);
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

export async function navigateAndReadLocation(url: string, opts?: RunOptions): Promise<string> {
  await open(url, opts);
  await waitNetworkIdle(opts);
  return evalJs("location.pathname + location.search", opts);
}

export async function readDocumentCookie(opts?: RunOptions): Promise<string> {
  return evalJs("document.cookie", opts);
}

export async function fill(selector: string, text: string, opts?: RunOptions): Promise<void> {
  await run(["fill", selector, text], opts);
}

export async function click(selector: string, opts?: RunOptions): Promise<void> {
  await run(["click", selector], opts);
}

export async function clickButton(name: string, opts?: RunOptions): Promise<void> {
  await run(["find", "role", "button", "click", "--name", name, "--exact"], opts);
}

export async function check(selector: string, opts?: RunOptions): Promise<void> {
  await run(["check", selector], opts);
}

export async function waitForSelector(
  selector: string,
  timeoutMs = 20_000,
  opts?: RunOptions,
): Promise<void> {
  await run(["wait", selector], { ...opts, timeoutMs });
}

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
  const screen = await evalJs("document.body.innerText.slice(0, 500)", opts);
  throw new Error(
    `waitForUrlContains: location never contained "${substring}" within ${timeoutMs}ms (last seen: "${last}", with ${JSON.stringify(screen)})`,
  );
}
