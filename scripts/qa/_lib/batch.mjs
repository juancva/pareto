import { spawnSync } from 'node:child_process';

export function abatch(sessionName, commands) {
  const input = JSON.stringify(commands);
  const result = spawnSync(
    'agent-browser',
    ['--session-name', sessionName, 'batch'],
    {
      input,
      encoding: 'utf8',
      timeout: 120_000,
    },
  );
  if (result.error) throw result.error;
  const stderr = result.stderr || '';
  if (result.status !== 0) {
    throw new Error(
      `agent-browser batch failed (exit ${result.status}):\n${stderr}`,
    );
  }
  return result.stdout || '';
}

export function abatchGet(sessionName, commands) {
  const out = abatch(sessionName, commands);
  const lines = out
    .split('\n')
    .map(l => l.replace(/\x1b\[[0-9;]*m/g, '').trim())
    .filter(Boolean);
  return lines[lines.length - 1] || '';
}

export function stripAnsi(s) {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}
