import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

export const APP = process.env.APP_URL;
export const API = process.env.SUPABASE_URL;
const PROXY = process.env.PROXY_URL;
const MAILPIT = process.env.MAILPIT_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const PASSWORD = "Ab12345678.";
export const NEW_PASSWORD = "Zx98765432!";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until(what, read, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await sleep(300);
  }
  throw new Error(`Timed out after ${timeoutMs}ms: ${what}`);
}

export function sql(query) {
  return execFileSync(
    "docker",
    ["exec", "supabase_db_pareto", "psql", "-U", "postgres", "-XqtA", "-v", "ON_ERROR_STOP=1", "-c", query],
    { encoding: "utf8" },
  ).trim();
}

export function databaseLog() {
  const result = execFileSync("sh", ["-c", "docker logs --since 5m supabase_db_pareto 2>&1"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return result;
}

async function auth(path, method, body) {
  const response = await fetch(`${API}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: SERVICE_KEY,
      authorization: `Bearer ${SERVICE_KEY}`,
      "content-type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(`auth ${path} answered ${response.status}: ${JSON.stringify(value)}`);
  return value;
}

export async function changeProfile(id, fields) {
  const response = await fetch(`${API}/rest/v1/profiles?id=eq.${id}`, {
    method: "PATCH",
    headers: {
      apikey: SERVICE_KEY,
      authorization: `Bearer ${SERVICE_KEY}`,
      "content-type": "application/json",
      prefer: "return=representation",
    },
    body: JSON.stringify(fields),
  });
  const rows = await response.json();
  if (!response.ok || rows.length !== 1) throw new Error(`profile change: ${JSON.stringify(rows)}`);
}

export function backdate(id, createdAt) {
  sql(`begin; alter table public.profiles disable trigger user; update public.profiles set created_at='${createdAt}' where id='${id}'; alter table public.profiles enable trigger user; commit`);
}

export function newEmail(label) {
  return `walk-${label}-${randomUUID().slice(0, 8)}@example.com`;
}

export async function createUser(label, { role = "standard", confirmed = true, name = ["Dana", "Walker"], password = PASSWORD } = {}) {
  const email = newEmail(label);
  const user = await auth("admin/users", "POST", {
    email,
    password: password ?? undefined,
    email_confirm: confirmed,
  });
  await changeProfile(user.id, { app_role: role, first_name: name[0], last_name: name[1] });
  return { id: user.id, email };
}

export const moveEmail = (id, email) => auth(`admin/users/${id}`, "PUT", { email, email_confirm: true });

export const deleteUser = (id) => auth(`admin/users/${id}`, "DELETE");

export async function actionLink(type, email, extra = {}) {
  const { hashed_token } = await auth("admin/generate_link", "POST", { type, email, ...extra });
  return `/confirm?token_hash=${hashed_token}&type=${type}`;
}

export async function mailTo(address, { subject = "", since = 0, timeoutMs = 25_000 } = {}) {
  return until(
    `an email to ${address} ${subject}`,
    async () => {
      const query = encodeURIComponent(`to:"${address}"`);
      const found = await (await fetch(`${MAILPIT}/api/v1/search?query=${query}&limit=20`)).json();
      const hit = (found.messages ?? []).find(
        (each) => each.Subject.includes(subject) && new Date(each.Created).getTime() >= since,
      );
      return hit && (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json();
    },
    timeoutMs,
  );
}

export async function mailCount(address) {
  const query = encodeURIComponent(`to:"${address}"`);
  const found = await (await fetch(`${MAILPIT}/api/v1/search?query=${query}&limit=50`)).json();
  return (found.messages ?? []).length;
}

export function linkIn(message) {
  const raw = (message.Text || message.HTML || "").replace(/&amp;/g, "&");
  const match = raw.match(/https?:\/\/[^\s"'<>\])]*\/confirm[^\s"'<>\])]*/);
  if (!match) throw new Error(`No confirm link in "${message.Subject}"`);
  return match[0];
}

async function fault(action, body) {
  const response = await fetch(`${PROXY}/__fault/${action}`, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
  });
  return response.json();
}

export const faults = {
  add: (rule) => fault("add", rule),
  clear: (id) => fault("clear", { id }),
  cut: (agent) => fault("cut", { agent }),
  hits: () => fault("hits"),
  state: () => fault("rules"),
};

export const dbError = JSON.stringify({
  code: "XX000",
  message: "forced database error",
  details: null,
  hint: null,
});
