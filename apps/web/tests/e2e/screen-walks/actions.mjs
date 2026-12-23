import { writeFileSync } from "node:fs";
import path from "node:path";
import { deflateSync, crc32 } from "node:zlib";
import { createUser, faults, sql, sleep, until, dbError } from "./backend.mjs";

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, sum]);
}

export function photo(name, [red, green, blue]) {
  const side = 128;
  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.concat(Array.from({ length: side }, () => Buffer.from([red, green, blue]))),
  ]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const file = path.resolve("walk-output", `${name}.png`);
  writeFileSync(
    file,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: side }, () => row)))),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
  return file;
}

export async function signedIn(make, label, options = {}, browserOptions = {}) {
  const user = await createUser(label, options);
  const page = make(browserOptions);
  await page.login(user.email);
  return { user, page };
}

export const signedInAdmin = (make, label, browserOptions) =>
  signedIn(make, label, { role: "admin", name: ["Ada", "Admin"] }, browserOptions);

export const userMenu = '[aria-label^="Open user menu"], [data-sidebar="footer"] button';

const editor = ".ProseMirror";

export const legalSaved = (slug) => (slug === "privacy" ? "Privacy Policy saved." : "Terms of Service saved.");

export async function openLegal(page, slug) {
  await page.open(`/admin/settings/legal${slug === "privacy" ? "?subtab=privacy" : ""}`);
  await until("the legal editor", () => page.has(editor), 20_000);
  await sleep(600);
}

export async function typeInEditor(page, text) {
  await page.run(["click", editor]);
  await page.run(["press", "Control+End"]);
  await page.run(["keyboard", "type", text]);
  await sleep(300);
}

export async function publishLegal(page, slug, text) {
  await openLegal(page, slug);
  await typeInEditor(page, text);
  await page.click("Save");
  await page.see(legalSaved(slug));
}

export async function saveAppName(page, name) {
  await page.open("/admin/settings/general");
  await until("the app name field", () => page.js("!!document.querySelector('#app-name') && !document.querySelector('#app-name').disabled"), 20_000);
  await page.fill("#app-name", name);
  await page.click("Save");
  await page.see("App name updated.");
}

export async function findUser(page, email) {
  await page.open(`/admin/users?search=${encodeURIComponent(email)}`);
  await page.see(email, 20_000);
  await until("one row", () => page.js("document.querySelectorAll('[aria-label=\"Row actions\"]').length === 1"), 15_000);
}

export async function rowAction(page, name) {
  await page.press('[aria-label="Row actions"]');
  await sleep(300);
  await page.click(name, { role: "menuitem" });
  await sleep(400);
}

export async function dropLive(page) {
  await faults.add({ id: "live", path: "^/never$", socket: true, agent: page.agent });
  const { cut } = await faults.cut(page.agent);
  return cut;
}

export const restoreLive = () => faults.clear("live");

export const failRpc = (name, extra = {}) =>
  faults.add({ id: name, path: `/rest/v1/rpc/${name}`, status: 500, body: dbError, ...extra });

export const currentVersions = () =>
  sql(
    "select 'privacy_policy:' || (select version from public.legal_pages where slug='privacy') || ',terms_of_service:' || (select version from public.legal_pages where slug='terms')",
  );

export const consentsOf = (userId) =>
  sql(
    `select coalesce(string_agg(document_type || ':' || document_version, ',' order by document_type), '') from public.user_consents where user_id='${userId}'`,
  );

export async function nativeBubbleBlocked(page) {
  return page.js("[...document.querySelectorAll('main form, form')].map((form) => ({ noValidate: form.noValidate, required: form.querySelectorAll('[required]').length }))");
}

export const errorCard = (page) =>
  page.js("(() => { const button = [...document.querySelectorAll('button')].find((el) => el.innerText.includes('Try again')); const card = button.closest('[data-slot=empty], [role=alert], .border') ?? button.parentElement; const rect = card.getBoundingClientRect(); return { left: rect.left, right: innerWidth - rect.right, className: card.className.slice(0, 80) }; })()");
