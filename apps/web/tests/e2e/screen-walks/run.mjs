import fs from "node:fs";
import path from "node:path";
import { faults } from "./backend.mjs";
import { Browser } from "./browser.mjs";

const group = process.env.WALK_GROUP;
const filter = process.env.WALK_FILTER ? new RegExp(process.env.WALK_FILTER) : /./;
const dir = path.resolve("walk-output/shots");
fs.mkdirSync(dir, { recursive: true });

const files = { auth: ["auth"], links: ["links"], account: ["account"], admin: ["admin"], strict: ["strict"], changes: ["changes"], dev: ["dev"] };
const walks = [];
for (const file of files[group]) {
  const module = await import(`./walks/${file}.mjs`);
  walks.push(...module.walks);
}

const results = [];

async function runWalk({ id, rows, run, devices = ["desktop", "mobile"], forcedErrors }, device) {
  const walk = { id, rows, device, group, dir, shots: [], checks: [], notes: [], browserErrors: [], consoleErrors: [] };
  const browsers = [];
  const make = (options = {}) => {
    const browser = new Browser(walk, options.device ?? device, {
      suffix: browsers.length ? `-${browsers.length}` : "",
      ...options,
    });
    browsers.push(browser);
    return browser;
  };
  const check = (label, passed, detail) => {
    walk.checks.push({ label, passed: Boolean(passed), detail: passed ? undefined : detail });
    console.log(`   ${passed ? "ok  " : "FAIL"} ${label}${passed || detail === undefined ? "" : ` :: ${JSON.stringify(detail).slice(0, 400)}`}`);
  };
  const note = (label, value) => {
    walk.notes.push({ label, value });
    console.log(`   note ${label}: ${JSON.stringify(value).slice(0, 600)}`);
  };
  if (!devices.includes(device)) return;
  const began = Date.now();
  console.log(`== ${id} (${device})`);
  try {
    await run({ make, check, note, device, walk });
  } catch (error) {
    walk.error = String(error?.message ?? error);
    console.log(`   ERROR ${walk.error}`);
    await browsers[0]?.shot("stopped-here").catch(() => undefined);
  }
  for (const browser of browsers) await browser.close();
  await faults.clear().catch(() => undefined);
  const unexpected = walk.consoleErrors.filter(({ line }) => !forcedErrors?.test(line));
  check("no console error and no hydration warning", unexpected.length === 0, unexpected.slice(0, 5));
  walk.seconds = Math.round((Date.now() - began) / 1000);
  walk.passed = !walk.error && walk.checks.length > 0 && walk.checks.every(({ passed }) => passed);
  console.log(`   ${walk.passed ? "PASS" : "FAILED"} in ${walk.seconds}s`);
  results.push(walk);
  fs.writeFileSync("walk-output/results.json", JSON.stringify(results, null, 2));
}

for (const walk of walks.filter(({ id }) => filter.test(id))) {
  for (const device of ["desktop", "mobile"]) await runWalk(walk, device);
}

const failed = results.filter(({ passed }) => !passed);
console.log(`\n${results.length} walks, ${failed.length} failed`);
for (const { id, device, error, checks } of failed) {
  console.log(`- ${id} (${device}): ${error ?? checks.filter(({ passed }) => !passed).map(({ label }) => label).join("; ")}`);
}
process.exitCode = failed.length || results.length === 0 ? 1 : 0;
