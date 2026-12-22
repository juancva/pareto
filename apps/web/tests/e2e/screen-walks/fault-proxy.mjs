import http from "node:http";
import net from "node:net";

const PORT = Number(process.env.PROXY_PORT ?? 55321);
const TARGET = new URL(process.env.SUPABASE_URL ?? "http://127.0.0.1:54321");
const APP_ORIGIN = process.env.APP_URL ?? "http://localhost:3000";
const CONTROL = "/__fault/";

let rules = [];
let hits = [];
const sockets = new Set();

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function reply(res, status, value) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(value));
}

function isBrowser(req) {
  return /Mozilla/.test(req.headers["user-agent"] ?? "");
}

function matches(rule, req) {
  if (rule.times !== undefined && rule.times <= 0) return false;
  if (rule.method && rule.method !== req.method) return false;
  if (!new RegExp(rule.path).test(req.url)) return false;
  if (rule.who === "browser" && !isBrowser(req)) return false;
  if (rule.who === "server" && isBrowser(req)) return false;
  return !rule.agent || (req.headers["user-agent"] ?? "").includes(rule.agent);
}

async function control(req, res) {
  const action = req.url.slice(CONTROL.length);
  const body = req.method === "POST" ? JSON.parse((await readBody(req)).toString() || "{}") : {};
  if (action === "add") {
    rules.push(body);
    return reply(res, 200, { ok: true });
  }
  if (action === "clear") {
    rules = body.id ? rules.filter((rule) => rule.id !== body.id) : [];
    if (!body.id) hits = [];
    return reply(res, 200, { ok: true });
  }
  if (action === "cut") {
    let cut = 0;
    for (const entry of sockets) {
      if (!entry.agent.includes(body.agent)) continue;
      entry.client.destroy();
      entry.upstream.destroy();
      cut += 1;
    }
    return reply(res, 200, { cut });
  }
  if (action === "hits") return reply(res, 200, hits);
  return reply(res, 200, { rules, sockets: [...sockets].map(({ agent }) => agent) });
}

function corsHeaders() {
  return {
    "access-control-allow-origin": APP_ORIGIN,
    "access-control-allow-headers": "*",
    "access-control-expose-headers": "*",
    "content-type": "application/json",
  };
}

function forward(req, res) {
  const headers = { ...req.headers, host: TARGET.host };
  const upstream = http.request(
    { host: TARGET.hostname, port: TARGET.port, method: req.method, path: req.url, headers },
    (answer) => {
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
    },
  );
  upstream.on("error", () => res.destroy());
  req.pipe(upstream);
}

const server = http.createServer(async (req, res) => {
  if (req.url.startsWith(CONTROL)) return control(req, res);
  const rule = req.method === "OPTIONS" ? undefined : rules.find((each) => matches(each, req));
  if (!rule) return forward(req, res);
  hits.push({ id: rule.id, method: req.method, url: req.url.split("?")[0], browser: isBrowser(req) });
  if (rule.times !== undefined) rule.times -= 1;
  if (rule.delayMs) await new Promise((resolve) => setTimeout(resolve, rule.delayMs));
  if (rule.abort) return req.socket.destroy();
  if (rule.status) {
    res.writeHead(rule.status, corsHeaders());
    return res.end(rule.body ?? "{}");
  }
  return forward(req, res);
});

server.on("upgrade", (req, client, head) => {
  const agent = req.headers["user-agent"] ?? "";
  const blocked = rules.some((rule) => rule.socket && agent.includes(rule.agent));
  if (blocked) {
    hits.push({ id: "socket", method: "UPGRADE", url: req.url.split("?")[0], browser: true });
    return client.destroy();
  }
  const upstream = net.connect(Number(TARGET.port), TARGET.hostname, () => {
    const lines = [`${req.method} ${req.url} HTTP/1.1`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = req.rawHeaders[i];
      lines.push(`${name}: ${name.toLowerCase() === "host" ? TARGET.host : req.rawHeaders[i + 1]}`);
    }
    upstream.write(`${lines.join("\r\n")}\r\n\r\n`);
    if (head.length > 0) upstream.write(head);
    client.pipe(upstream);
    upstream.pipe(client);
  });
  const entry = { agent, client, upstream };
  sockets.add(entry);
  const drop = () => {
    sockets.delete(entry);
    client.destroy();
    upstream.destroy();
  };
  for (const socket of [client, upstream]) {
    socket.on("error", drop);
    socket.on("close", drop);
  }
});

server.listen(PORT, "0.0.0.0", () => console.log(`fault proxy on ${PORT} to ${TARGET.origin}`));
