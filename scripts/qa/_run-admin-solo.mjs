// Run admin scripts one at a time with full daemon clean between each.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

function killDaemon() {
  spawnSync('pkill', ['-9', '-f', 'agent-browser-darwin'], { stdio: 'ignore' });
  spawnSync('pkill', ['-9', '-f', 'Google Chrome for Testing'], { stdio: 'ignore' });
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const r = spawnSync('pgrep', ['-f', 'agent-browser-darwin|Google Chrome for Testing']);
    if (r.status !== 0) {
      spawnSync('sleep', ['1']);
      return;
    }
    spawnSync('sleep', ['0.3']);
  }
}

const QA_DIR = resolve('scripts/qa');
const OUT_DIR = resolve('docs/qa/2026-05-09-overnight-autonomous-qa/runs/_phase-3-admin-solo');
mkdirSync(OUT_DIR, { recursive: true });

const scripts = ['admin-rls-gate.mjs', 'admin-audit-logs.mjs', 'admin-settings.mjs', 'admin-users.mjs'];
const summary = { ts: Date.now(), results: [] };
const TIMEOUT = 240_000;

for (const s of scripts) {
  killDaemon();
  const start = Date.now();
  let status = 'pass', stderrTail = '';
  try {
    execFileSync('node', [resolve(QA_DIR, s)], { stdio: 'pipe', timeout: TIMEOUT, env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  } catch (e) {
    status = 'fail';
    stderrTail = (e.stderr?.toString() || e.message || '').slice(-1500);
  }
  const ms = Date.now() - start;
  summary.results.push({ script: s, status, ms, stderrTail });
  console.log(`${status.toUpperCase().padEnd(4)} ${ms.toString().padStart(6)}ms  ${s}`);
}
killDaemon();

const passed = summary.results.filter(r => r.status === 'pass').length;
summary.passed = passed;
summary.failed = scripts.length - passed;
writeFileSync(resolve(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(`\n${passed}/${scripts.length} admin scripts passed.`);
