// Re-run only admin + auth scripts (account flows already pass consistently).
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

function killDaemon() {
  spawnSync('pkill', ['-9', '-f', 'agent-browser-darwin'], { stdio: 'ignore' });
  spawnSync('pkill', ['-9', '-f', 'Google Chrome for Testing'], { stdio: 'ignore' });
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const r = spawnSync('pgrep', ['-f', 'agent-browser-darwin|Google Chrome for Testing']);
    if (r.status !== 0) return;
    spawnSync('sleep', ['0.2']);
  }
}

const QA_DIR = resolve('scripts/qa');
const OUT_DIR = resolve('docs/qa/2026-05-09-overnight-autonomous-qa/runs/_phase-3-retry');
mkdirSync(OUT_DIR, { recursive: true });

const scripts = [
  'admin-audit-logs.mjs',
  'admin-rls-gate.mjs',
  'admin-settings.mjs',
  'admin-users.mjs',
  'auth-login.mjs',
  'auth-logout.mjs',
  'auth-reset.mjs',
];

const summary = { ts: Date.now(), total: scripts.length, results: [] };
const TIMEOUT = 180_000;

for (const s of scripts) {
  killDaemon();
  const start = Date.now();
  let status = 'pass', stdout = '', stderr = '';
  try {
    stdout = execFileSync('node', [resolve(QA_DIR, s)], { stdio: 'pipe', timeout: TIMEOUT, env: { ...process.env, NODE_NO_WARNINGS: '1' } }).toString();
  } catch (e) {
    status = 'fail';
    stdout = e.stdout?.toString() || '';
    stderr = e.stderr?.toString() || e.message || '';
  }
  const ms = Date.now() - start;
  summary.results.push({ script: s, status, ms, stdoutTail: stdout.slice(-1500), stderrTail: stderr.slice(-2000) });
  console.log(`${status.toUpperCase().padEnd(4)} ${ms.toString().padStart(6)}ms  ${s}`);
}

const passed = summary.results.filter(r => r.status === 'pass').length;
summary.passed = passed;
summary.failed = summary.total - passed;
writeFileSync(resolve(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(`\n${passed}/${summary.total} retry scripts passed.`);
