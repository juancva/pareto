# QA Scripts (autonomous E2E)

Used by overnight QA runs. Each script is a self-contained `.mjs` that orchestrates `agent-browser` CLI + Mailpit + Supabase asserts.

## Conventions

- **Naming:** `<area>-<flow>.mjs` (e.g., `auth-signup.mjs`, `account-change-email.mjs`).
- **Test data namespace:** every test user uses `qa-<flow>-<timestamp>@example.com` to avoid run-to-run collisions. Test password: `Password123!` (matches seed).
- **Existing seed users:** `admin@test.com` (admin role), `owner@test.com` (standard, org owner), `member@test.com` (standard, member). Password `Password123!` for all.
- **Base URL:** `http://localhost:3000`.
- **Browser session:** use `--session-name qa-<flow>` so flows do not pollute each other.

## Helpers

- `_lib/mailpit.mjs`: `waitForEmailLink({ to, subject })` returns first URL in latest matching email.
- `_lib/db-assert.mjs`: `findUserByEmail`, `findProfileByEmail`, `findAuditLogsForUser`, `cleanupNamespace`, `assert`.
- `_lib/runner.mjs`: shared step/result tracking with safe argv-based subprocess calls.

## Script skeleton (use runner helper, not raw exec)

```js
#!/usr/bin/env node
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runFlow, ab, shot } from './_lib/runner.mjs';
import { waitForEmailLink, deleteAll as clearMail } from './_lib/mailpit.mjs';
import { cleanupNamespace, findUserByEmail, findProfileByEmail, assert } from './_lib/db-assert.mjs';

const FLOW = 'auth-signup';
const TS = Date.now();
const EMAIL = `qa-${FLOW}-${TS}@example.com`;
const RUN_DIR = resolve(`docs/qa/2026-05-09-overnight-autonomous-qa/runs/${FLOW}-iter1`);

await runFlow({ flow: FLOW, runDir: RUN_DIR }, async ({ step }) => {
  await cleanupNamespace(`qa-${FLOW}-`);
  await clearMail();

  await step('open signup', () => {
    ab(['open', 'http://localhost:3000/sign-up']);
    shot(RUN_DIR, '01-signup');
  });

  await step('fill form', () => {
    ab(['fill', 'input[name="email"]', EMAIL]);
    ab(['fill', 'input[name="password"]', 'Password123!']);
    ab(['fill', 'input[name="repeat-password"]', 'Password123!']);
    shot(RUN_DIR, '02-filled');
  });

  await step('submit', () => {
    ab(['click', 'button[type="submit"]']);
    ab(['wait', '2000']);
    shot(RUN_DIR, '03-after-submit');
  });

  await step('db: user exists', async () => {
    const u = await findUserByEmail(EMAIL);
    assert(u, 'auth user not created');
  });

  // teardown done in runFlow finally
  await cleanupNamespace(`qa-${FLOW}-`);
});
```

## Asserts to capture (per step, when relevant)

1. **DOM**: success message visible, error not visible, redirect URL correct.
2. **DB**: user/profile/audit_log row created with expected fields.
3. **Console**: scan with `ab(['errors'])` for unexpected page errors.
4. **Network**: scan with `ab(['network', 'requests', '--filter', '4..|5..'])` for unexpected failed requests.

## Anti-patterns

- No real emails (use Mailpit only).
- No `admin@test.com` mutations that change role (avoid bricking seed).
- No raw shell strings: pass argv arrays to runner so spaces/special chars in test data do not break.
- No leaking test users (always cleanup at start AND end).
