import { spawn } from "node:child_process";

const BIN = process.env.AGENT_BROWSER_BIN ?? "agent-browser";
const DEFAULT_TIMEOUT_MS = Number(process.env.AGENT_BROWSER_TIMEOUT_MS ?? "15000");

const TRANSIENT_DAEMON_RE =
  /Connection refused|Failed to connect: No such file|daemon may be busy|daemon.*unresponsive/i;

const LOCATION = "location.pathname + location.search";
const OPERATIONS_WITHOUT_SECRETS = new Set(["check", "click", "close", "find", "tab", "wait"]);

const awayFromTheDevToolbar = (selector: string) =>
  `document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: "center" })`;

const withoutQueries = (text: string) => text.replace(/[?#][^\s"'<>]+/g, "");

interface RunOptions {
  session?: string;
  timeoutMs?: number;
}

interface RunResult {
  outcome: string;
  stdout: string;
  stderr: string;
}

function runCommand(args: string[], timeoutMs: number): Promise<RunResult> {
  return new Promise((resolve) => {
    const proc = spawn(BIN, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const finish = (outcome: string) => {
      clearTimeout(timer);
      resolve({ outcome, stdout, stderr });
    };
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      finish("timed out");
    }, timeoutMs);
    proc.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    proc.on("error", (error: NodeJS.ErrnoException) => finish(`did not start (${error.code})`));
    proc.on("close", (code) => finish(`exited ${code}`));
  });
}

async function run(args: string[], opts: RunOptions = {}): Promise<string> {
  const [operation = ""] = args;
  const fullArgs = opts.session ? ["--session", opts.session, ...args] : args;
  const startedAt = Date.now();
  const attempt = () => runCommand(fullArgs, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  let result = await attempt();
  for (const backoff of [500, 1000]) {
    if (result.outcome === "exited 0" || !TRANSIENT_DAEMON_RE.test(result.stderr)) break;
    await new Promise((resolve) => setTimeout(resolve, backoff));
    result = await attempt();
  }
  if (result.outcome === "exited 0") return result.stdout.trim();
  const said = OPERATIONS_WITHOUT_SECRETS.has(operation)
    ? withoutQueries(`: ${result.stderr.trim()} ${result.stdout.trim()}`)
    : "";
  throw new Error(
    `agent-browser ${operation} ${result.outcome} after ${Date.now() - startedAt}ms${said}`,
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
}

export async function setCookie(cookie: CookieSpec, opts?: RunOptions): Promise<void> {
  const args = ["cookies", "set", cookie.name, cookie.value, "--domain", cookie.domain];
  if (cookie.path) args.push("--path", cookie.path);
  if (cookie.sameSite) args.push("--sameSite", cookie.sameSite);
  await run(args, opts);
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

export async function setViewport(width: number, height: number, opts?: RunOptions): Promise<void> {
  await run(["set", "viewport", String(width), String(height)], opts);
}

export async function close(opts?: RunOptions): Promise<void> {
  await run(["close"], opts).catch(() => undefined);
}

export async function readDocumentCookie(opts?: RunOptions): Promise<string> {
  return evalJs("document.cookie", opts);
}

export async function fill(selector: string, text: string, opts?: RunOptions): Promise<void> {
  await waitForHydration(selector, undefined, opts);
  const isTyped = await evalJs(
    `(() => {
      const field = document.querySelector(${JSON.stringify(selector)});
      field.focus();
      field.select();
      return document.execCommand("insertText", false, ${JSON.stringify(text)});
    })()`,
    opts,
  );
  if (isTyped !== "true") throw new Error(`The browser could not type in ${selector}`);
}

export async function click(selector: string, opts?: RunOptions): Promise<void> {
  await evalJs(awayFromTheDevToolbar(selector), opts);
  await run(["click", selector], opts);
}

export async function hover(selector: string, opts?: RunOptions): Promise<void> {
  await run(["hover", selector], opts);
}

export async function moveMouse(x: number, y: number, opts?: RunOptions): Promise<void> {
  await run(["mouse", "move", String(x), String(y)], opts);
}

export async function press(key: string, opts?: RunOptions): Promise<void> {
  await run(["press", key], opts);
}

export async function clickButton(name: string, opts?: RunOptions): Promise<void> {
  await run(["find", "role", "button", "click", "--name", name, "--exact"], opts);
}

export async function clickOption(name: string): Promise<void> {
  await waitUntilStill("[role=listbox]");
  await run(["find", "role", "option", "click", "--name", name, "--exact"]);
}

export async function check(selector: string, opts?: RunOptions): Promise<void> {
  await run(["check", selector], opts);
}

export async function waitForSelector(
  selector: string,
  timeoutMs = 20_000,
  opts?: RunOptions,
): Promise<void> {
  try {
    await run(["wait", selector], { ...opts, timeoutMs });
  } catch (cause) {
    throw new Error(`The page never had ${selector}. ${await whatThePageShows(opts)}`, { cause });
  }
}

async function whatThePageShows(opts?: RunOptions): Promise<string> {
  const page = await evalJs(
    `${LOCATION} + "\\n" + document.body.innerText.slice(0, 500)`,
    opts,
  ).catch(() => "nothing that the browser can read");
  return `It shows: ${withoutQueries(page)}`;
}

async function waitUntilContains(
  expression: string,
  substring: string,
  timeoutMs: number,
  opts?: RunOptions,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await evalJs(expression, opts);
    if (value.includes(substring)) return value;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(
    `The page never had "${substring}" in ${timeoutMs}ms. ${await whatThePageShows(opts)}`,
  );
}

export const waitForUrlContains = (substring: string, timeoutMs = 15_000) =>
  waitUntilContains(LOCATION, substring, timeoutMs);

export const waitForHydration = (selector: string, timeoutMs = 20_000, opts?: RunOptions) =>
  waitUntilContains(
    `Object.keys(document.querySelector(${JSON.stringify(selector)}) ?? {}).join()`,
    "__reactProps",
    timeoutMs,
    opts,
  );

export const waitUntilStill = (selector: string, timeoutMs = 20_000) =>
  waitUntilContains(
    `document.querySelector(${JSON.stringify(selector)})?.getAnimations().length === 0`,
    "true",
    timeoutMs,
  );

export const waitForText = (text: string, timeoutMs = 20_000) =>
  waitUntilContains("document.body.innerText", text, timeoutMs);
