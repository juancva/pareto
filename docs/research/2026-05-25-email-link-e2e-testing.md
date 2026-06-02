---
TITLE: Email-link E2E testing research (Supabase auth flows)
AI_CONTEXT: Reference for ADR-0109. Load when implementing test helpers for email-dependent auth flows (signup confirmation, password recovery, OTP) or deciding how to obtain an email link in a test.
DEPENDENCIES:
  - docs/decisions/0109-email-link-e2e-testing-strategy.md
TECH: [supabase, nextjs, playwright, testsprite]
---

# E2E Testing of Email-Dependent Auth Flows

Date: 2026-05-25. Source: research agent run, web research (2026 best practices). Decision recorded in ADR-0109.

## Comparison of 7 approaches

| # | Approach | Setup | CI reliability | Fork-friendly | Security risk | Local | Staging/prod | Use for |
|---|---|---|---|---|---|---|---|---|
| 1 | Mailpit/Inbucket HTTP API | Low | High | High (ships with CLI) | Negligible | Yes | No | Email-content validation (secondary) |
| 2 | Disposable inbox (Mailosaur, testmail.app) | Medium | High | Medium (key, cost) | Low | overkill | Yes | Staging / cloud runner |
| 3 | `auth.admin.generateLink` | Low | Very high | High | Medium (service_role server-only) | Yes | Yes | PRIMARY for link flows |
| 4 | DB token extraction | Medium | High | Medium (test migration) | Low | Yes | No | OTP/numeric-code flows |
| 5 | `enable_confirmations = false` | Very low | Very high | High | HIGH (hides confirm bugs) | Yes | Never | Local fast-iteration smoke only |
| 6 | Resend API (read sent email) | Medium | Medium (delivery delay) | Low | Medium | No | Yes | Email content QA on staging |
| 7 | Real webmail via agent-browser | High | Low (CAPTCHA/2FA) | Very low | High | No | No | NEVER |

## Recommendation (see ADR-0109)

NOTE: this recommendation was REFINED under a no-simulation constraint set by the user
(test the REAL email that is actually sent, do not bypass the send). The refinement
SUPERSEDES the original "generateLink primary" framing. Final decision:

- **Primary (local + CI): Mailpit** (bundled in `supabase start`, ports 54324 HTTP / 54325 SMTP). GoTrue actually sends the email; the test reads the REAL email via the HTTP API and extracts the REAL link. Zero cost, zero forker dependency. This is the real-email test.
- **Optional (staging): Resend API** (`GET /emails/:id`, `html` field) to prove the real production provider path. Needs the forker's `RESEND_API_KEY`; not in default CI.
- **Demoted: `auth.admin.generateLink`** — generates the link without sending the email, so it does NOT test the email/template/SMTP. Keep only for unit tests of post-confirmation redirect, never as the real-email test.
- **Rejected: disposable inbox services** (Mailosaur, testmail.app, MailSlurp) — paid + forces every forker into a signup/API-key dependency.
- **Rejected: MailHog/Inbucket/smtp4dev** — Mailpit already ships with the CLI.
- **Never:** real webmail (Gmail) via agent-browser.

Mailpit gotcha: reverse-DNS delay (~8s) on Docker Desktop macOS (Supabase CLI #4451, fixed via `MP_SMTP_DISABLE_RDNS=true` in recent CLI). Always poll for the message with a timeout, never a fixed `sleep`. Parallel safety: unique email per test + pre-signup timestamp filter; do not global-DELETE.

## Concrete mechanisms

### Mailpit HTTP API (local, port 54324)

Supabase CLI ships Mailpit (the `[inbucket]` config key is legacy; switched in CLI v1.107+). SMTP capture on 54325, web/API on 54324.

```
GET    http://127.0.0.1:54324/api/v1/messages
GET    http://127.0.0.1:54324/api/v1/message/{ID}      -> { HTML, Text, ... }
GET    http://127.0.0.1:54324/api/v1/search?query=to:user@example.com
DELETE http://127.0.0.1:54324/api/v1/messages          -> purge (teardown)
```

```typescript
// packages/tests/helpers/mailpit.ts
const MAILPIT_BASE = 'http://127.0.0.1:54324/api/v1';
async function waitForEmailTo(recipient: string, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_BASE}/search?query=to:${recipient}`);
    const { messages } = await res.json();
    if (messages?.length > 0) {
      return fetch(`${MAILPIT_BASE}/message/${messages[0].ID}`).then(r => r.json());
    }
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error(`No email to ${recipient} within ${timeoutMs}ms`);
}
function extractLink(text: string): string {
  const m = text.match(/https?:\/\/[^\s"<>]+token[^\s"<>]+/);
  if (!m) throw new Error('No auth link found in email body');
  return m[0];
}
```

### auth.admin.generateLink (PRIMARY)

```typescript
// packages/tests/helpers/auth.ts  (server-side only, service_role key)
import { createClient } from '@supabase/supabase-js';
const adminClient = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

async function getPasswordResetLink(email: string): Promise<string> {
  const { data, error } = await adminClient.auth.admin.generateLink({
    type: 'recovery', email,
    options: { redirectTo: 'http://localhost:3000/update-password' },
  });
  if (error) throw error;
  return data.properties.action_link;
}
async function getSignupConfirmLink(email: string, password: string): Promise<string> {
  const { data, error } = await adminClient.auth.admin.generateLink({ type: 'signup', email, password });
  if (error) throw error;
  return data.properties.action_link;
}
```

REST equivalent for non-JS runners:
```
POST https://<project>.supabase.co/auth/v1/admin/generate_link
Authorization: Bearer <SERVICE_ROLE_KEY>
{ "type": "recovery", "email": "admin@test.com" }   ->  { "action_link": "https://...", "user": {...} }
```

Playwright usage:
```typescript
test('password reset flow', async ({ page }) => {
  const resetLink = await getPasswordResetLink('admin@test.com');
  await page.goto(resetLink);                 // lands on /update-password with valid recovery session
  await page.fill('input[name="password"]', 'NewSecurePass!1');
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/portal/dashboard');
});
```

### Guarded test route (cloud runner / TestSprite)

```typescript
// apps/web/app/api/test/generate-link/route.ts  -- MUST NOT ship in production
export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === 'production') return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { type, email, password } = await req.json();
  const { createClient } = await import('@supabase/supabase-js');
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const { data, error } = await admin.auth.admin.generateLink({ type, email, password });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ action_link: data.properties.action_link });
}
```

### OTP flows: test-only DB trigger

Pins code `123456` for `@test.example.com` users (Clerk-style universal test code). Gate to non-production migrations (`supabase/migrations/test/`). Then `supabase.auth.verifyOtp({ email, token: '123456', type: 'recovery' })` completes the flow without email.

## Industry consensus (2026)

Canonical Supabase pattern: `generateLink` for link flows, DB trigger for OTP, Mailpit for content validation. External services (testmail.app, Mailosaur) only when the runner cannot reach localhost. Confirmed via Supabase community repos (supabase-community/e2e, supawright), Makerkit, Clerk test-email pattern.

## Sources

- Supabase: auth.admin.generateLink JS reference; self-hosting generate email action link (REST); local dev testing and linting
- Mailpit: API v1 docs; integration testing guide
- supabase/cli issue #5222 (Inbucket -> Mailpit naming)
- Makerkit: Mailpit local email dev; Playwright E2E (Mailbox pattern)
- bekapod.dev: Supabase magic login testing with Playwright (Inbucket API + polling)
- amillionmonkeys.co.uk: Supabase OTP with Playwright DB trigger (2025-11-06)
- testmail.app: automated signup testing with Playwright
- Clerk: test emails and phones; Resend: list sent emails, get email content
- supabase-community/e2e; isaacharrisholt/supawright; mailpit-api npm
