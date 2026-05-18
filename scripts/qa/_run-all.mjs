// Driver: run all QA flows in series, capture pass/fail summary.
// Kills agent-browser daemon between scripts so a stuck flow cannot poison the next one.
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

function killDaemon() {
  // Best-effort: kill any lingering agent-browser/Chrome daemon between scripts,
  // then poll until all matching processes are gone (max 5s) so the next script
  // does not race against the dying daemon.
  spawnSync('pkill', ['-9', '-f', 'agent-browser-darwin'], { stdio: 'ignore' });
  spawnSync('pkill', ['-9', '-f', 'Google Chrome for Testing'], { stdio: 'ignore' });
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const r = spawnSync('pgrep', ['-f', 'agent-browser-darwin|Google Chrome for Testing']);
    if (r.status !== 0) return;
    const sleep = spawnSync('sleep', ['0.2']);
    void sleep;
  }
}

const QA_DIR = resolve('scripts/qa');
const OUT_DIR = resolve('docs/qa/2026-05-09-overnight-autonomous-qa/runs/_phase-2-fresh');
mkdirSync(OUT_DIR, { recursive: true });

const scripts = readdirSync(QA_DIR)
  .filter(f => f.endsWith('.mjs') && !f.startsWith('_'))
  .sort();

const summary = { ts: Date.now(), total: scripts.length, results: [] };
const PER_SCRIPT_TIMEOUT_MS = 180_000;

for (const s of scripts) {
  killDaemon();
  const start = Date.now();
  let status = 'pass';
  let stdout = '';
  let stderr = '';
  try {
    const out = execFileSync('node', [resolve(QA_DIR, s)], {
      stdio: 'pipe',
      timeout: PER_SCRIPT_TIMEOUT_MS,
      env: { ...process.env, NODE_NO_WARNINGS: '1' },
    });
    stdout = out.toString();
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
console.log(`\n${passed}/${summary.total} scripts passed.`);
process.exit(summary.failed > 0 ? 1 : 0);
