import { spawn } from "node:child_process";
import path from "node:path";
import { APP, PASSWORD, sleep, until } from "./backend.mjs";

const DEVICES = {
  desktop: { viewport: ["1440", "900"] },
  mobile: { viewport: ["390", "844", "2"] },
};
const TRANSIENT = /Connection refused|daemon may be busy|unresponsive|os error/i;

function runOnce(args, timeoutMs, env) {
  return new Promise((resolve, reject) => {
    const child = spawn("agent-browser", args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`agent-browser took over ${timeoutMs}ms: ${args.slice(4).join(" ").slice(0, 200)}`));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (err += chunk));
    child.on("error", reject);
    child.on("exit", (code) => {
      clearTimeout(timer);
      setTimeout(() => resolve({ code, out: out.trim(), err: err.trim() }), 20);
    });
  });
}

const PAGE_FACTS = `(() => {
  const shown = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  const doc = document.documentElement;
  const wide = [...document.querySelectorAll('body *')].filter((el) => shown(el) && el.getBoundingClientRect().right > doc.clientWidth + 1).slice(0, 5).map((el) => el.tagName + '.' + String(el.className).slice(0, 60));
  return {
    url: location.pathname + location.search,
    title: document.title,
    h1: [...document.querySelectorAll('h1')].filter(shown).map((el) => el.innerText),
    skeletons: [...document.querySelectorAll('[data-slot=skeleton]')].filter(shown).length,
    scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, wide: doc.scrollWidth > doc.clientWidth ? wide : [],
    mainWide: (() => { const main = document.querySelector('main'); return main && main.scrollWidth > main.clientWidth + 1 ? [main.scrollWidth, main.clientWidth] : null; })(),
    dialogOut: [...document.querySelectorAll('[role=dialog], [role=alertdialog], [role=menu]')].filter(shown).map((el) => el.getBoundingClientRect()).filter((r) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map((r) => [r.left, r.top, r.right, r.bottom]),
    textLength: document.body.innerText.trim().length,
  };
})()`;

export class Browser {
  constructor(walk, device, { suffix = "", initScript, timeZone, height, address } = {}) {
    this.walk = walk;
    this.device = device;
    this.session = `w${process.pid}-${walk.id}-${device}${suffix}`.toLowerCase();
    this.agent = `walk/${this.session}`;
    this.initScript = initScript;
    this.started = false;
    this.env = timeZone ? { TZ: timeZone } : {};
    this.height = height;
    this.headers = address ? ["--headers", JSON.stringify({ "x-forwarded-for": address })] : [];
  }

  async run(args, timeoutMs = 45_000) {
    const base = ["--session", this.session];
    const kind = this.device === "mobile" ? "Linux; Android 14; Pixel 8" : "X11; Linux x86_64";
    base.push("--user-agent", `Mozilla/5.0 (${kind}) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 ${this.agent}`);
    if (this.initScript) base.push("--init-script", this.initScript);
    let result;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      result = await runOnce([...base, ...args], timeoutMs, this.env);
      if (result.code === 0) return result.out;
      if (!TRANSIENT.test(result.err)) break;
      await sleep(700);
    }
    throw new Error(`agent-browser ${args.join(" ").slice(0, 200)}: ${(result.err || result.out).slice(0, 400)}`);
  }

  async start() {
    if (this.started) return;
    this.started = true;
    await this.run(["open", "about:blank"], 60_000);
    const [width, height, ...scale] = DEVICES[this.device].viewport;
    await this.run(["set", "viewport", width, this.height ?? height, ...scale]);
  }

  async open(target) {
    await this.start();
    await this.declineCookies();
    await this.run([...this.headers, "open", target.startsWith("http") ? target : `${APP}${target}`], 60_000);
  }

  async declineCookies() {
    if (this.declined) return;
    await this.run(["open", `${APP}/legal/terms`], 60_000);
    const banner = '[aria-label="Cookie consent"] button:first-of-type';
    await until("the cookie banner", () => this.has(banner), 6000).catch(() => undefined);
    if (await this.has(banner)) {
      await this.run(["click", banner]);
      this.declined = true;
      await sleep(400);
    }
  }

  async js(expression) {
    const raw = await this.run(["eval", expression]);
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  has(selector) {
    return this.js(`!!document.querySelector(${JSON.stringify(selector)})`).then((value) => value === true);
  }

  text() {
    return this.js("document.body.innerText").then(String);
  }

  url() {
    return this.js("location.pathname + location.search").then(String);
  }

  async see(text, timeoutMs = 15_000) {
    const flat = (value) => value.replace(/\s+/g, " ").toLowerCase();
    let last = "";
    try {
      return await until(
        `the text "${text}"`,
        async () => {
          last = await this.text().catch((error) => error.message);
          return flat(last).includes(flat(text));
        },
        timeoutMs,
      );
    } catch (error) {
      throw new Error(`${error.message}; at ${await this.url().catch(() => "?")} the page says: ${flat(last).slice(0, 500)}`);
    }
  }

  async seesNow(text) {
    const flat = (value) => value.replace(/\s+/g, " ").toLowerCase();
    return flat(await this.text()).includes(flat(text));
  }

  async at(part, timeoutMs = 25_000) {
    let last = "";
    try {
      await until(part, async () => (last = await this.url().catch(() => "")).includes(part), timeoutMs);
    } catch {
      throw new Error(`Expected a URL with "${part}", stayed at "${last}": ${(await this.text().catch(() => "")).slice(0, 300)}`);
    }
    return last;
  }

  async click(name, { role = "button", exact = true } = {}) {
    await until(
      `a ${role} "${name}"`,
      () => this.run(["find", role === "any" ? "text" : "role", ...(role === "any" ? [name] : [role]), "click", ...(role === "any" ? [] : ["--name", name]), ...(exact ? ["--exact"] : [])], 20_000).then(() => true, (error) => ((this.lastClickError = error.message), false)),
      12_000,
    ).catch((error) => {
      throw new Error(`${error.message}: ${this.lastClickError}`);
    });
  }

  async press(selector) {
    await until(selector, () => this.has(selector), 12_000);
    await until(`a click on ${selector}`, () => this.run(["click", selector]).then(() => true, () => false), 10_000);
  }

  async tap({ x, y }) {
    const socket = new WebSocket(await this.run(["get", "cdp-url"]));
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = () => reject(new Error("The browser did not accept the touch connection"));
    });
    let last = 0;
    const waiting = new Map();
    socket.onmessage = ({ data }) => {
      const { id, result, error } = JSON.parse(data);
      if (!waiting.has(id)) return;
      const { resolve, reject } = waiting.get(id);
      if (error) reject(new Error(error.message));
      else resolve(result);
    };
    const send = (method, params = {}, sessionId) =>
      new Promise((resolve, reject) => {
        last += 1;
        waiting.set(last, { resolve, reject });
        socket.send(JSON.stringify({ id: last, method, params, sessionId }));
        setTimeout(() => reject(new Error(`${method} did not answer`)), 10_000).unref();
      });
    try {
      const { targetInfos } = await send("Target.getTargets");
      const target = targetInfos.find(({ type, url }) => type === "page" && url.startsWith(APP));
      const { sessionId } = await send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
      await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 }, sessionId);
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }, sessionId);
      await sleep(80);
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }, sessionId);
      await sleep(600);
    } finally {
      socket.close();
    }
  }

  async fill(selector, value) {
    await until(selector, () => this.has(selector), 15_000);
    await this.run(["fill", selector, value]);
  }

  async shot(name) {
    await sleep(700);
    const file = `${this.walk.id}--${name}--${this.device}.png`;
    await this.run(["screenshot", path.join(this.walk.dir, file)]);
    const facts = await this.js(PAGE_FACTS);
    this.walk.shots.push({ file, ...facts });
    await this.readErrors(facts.url);
    return facts;
  }

  async login(email, password = PASSWORD, { returnUrl } = {}) {
    await this.open(returnUrl ? `/login?return-url=${encodeURIComponent(returnUrl)}` : "/login");
    await sleep(500);
    await this.fill('input[name="email"]', email);
    await this.fill('input[name="password"]', password);
    await this.click("Login");
    await until("to leave /login", async () => !(await this.url()).startsWith("/login"), 25_000).catch(async (error) => {
      throw new Error(`${error.message}: ${(await this.text()).slice(0, 300)}`);
    });
  }

  async readErrors(url) {
    const errors = await this.run(["errors"]).catch(() => "");
    const log = await this.run(["console"]).catch(() => "");
    const lines = [...errors.split("\n"), ...log.split("\n").filter((line) => /^\[error\]|hydrat/i.test(line))].filter((line) => line.trim() && !/^\s+at /.test(line));
    const known = new Set(this.walk.consoleErrors.map(({ line }) => line));
    for (const line of lines.map((each) => each.slice(0, 700))) {
      if (!known.has(line)) this.walk.consoleErrors.push({ line, url });
      known.add(line);
    }
  }

  async close() {
    if (!this.started) return;
    await this.readErrors(await this.url().catch(() => "?"));
    const errors = await this.run(["errors"]).catch((error) => error.message);
    const log = await this.run(["console"]).catch((error) => error.message);
    this.walk.browserErrors.push({ session: this.session, errors, console: log.slice(-4000) });
    await this.run(["close"]).catch(() => undefined);
  }
}
