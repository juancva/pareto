/**
 * batch.mjs — agent-browser batch helper
 *
 * Sends multiple commands to agent-browser in a single process via stdin batch mode.
 * This keeps the browser daemon alive across all commands in the batch.
 *
 * Usage:
 *   import { abatch, abatchGet } from './_lib/batch.mjs';
 *
 *   // Run commands, discard output (e.g. navigation + fills + clicks)
 *   abatch('my-session', [
 *     ['open', 'http://localhost:3000/login'],
 *     ['wait', '--load', 'networkidle'],
 *     ['wait', 'input[autocomplete="email"]'],
 *     ['fill', 'input[autocomplete="email"]', 'user@test.com'],
 *     ['fill', 'input[autocomplete="current-password"]', 'Password123!'],
 *     ['click', 'button[type="submit"]'],
 *     ['wait', '--load', 'networkidle'],
 *   ]);
 *
 *   // Run commands, get last line of output (e.g. eval, snapshot)
 *   const url = abatchGet('my-session', [
 *     ['eval', 'window.location.href'],
 *   ]);
 */
import { spawnSync } from 'node:child_process';

/**
 * Run agent-browser commands as a batch.
 * Commands are sent via stdin as a JSON array of string arrays.
 * Throws on non-zero exit.
 * Returns combined stdout string.
 */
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

/**
 * Run a batch and return the last non-empty line of stdout.
 * Useful for commands like eval that produce output on the final line.
 */
export function abatchGet(sessionName, commands) {
  const out = abatch(sessionName, commands);
  const lines = out
    .split('\n')
    .map(l => l.replace(/\x1b\[[0-9;]*m/g, '').trim()) // strip ANSI
    .filter(Boolean);
  return lines[lines.length - 1] || '';
}

/**
 * Strip ANSI color codes from a string.
 */
export function stripAnsi(s) {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}
