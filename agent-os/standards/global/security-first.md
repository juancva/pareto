# Security-First Development

Never trust the frontend. Validate server-side. RLS everywhere.

> **Analogía:** Como un aeropuerto — no importa que el pasajero diga "soy piloto", el control de seguridad revisa su identificación (auth), verifica que puede pasar por esa puerta (authorization), y escanea su equipaje (input validation). El frontend es la aerolínea que te vendió el ticket — no es security.

## The 3 Layers

```
Layer 1: Authentication — WHO is the user?
  → Supabase Auth (JWT, session, magic link)
  → Never roll your own auth

Layer 2: Authorization — WHAT can they do?
  → RLS policies (database level)
  → Edge Function auth checks (API level)

Layer 3: Input Validation — WHAT did they send?
  → Zod schemas (server-side)
  → DB constraints (CHECK, NOT NULL, UNIQUE)
```

## Input Validation Patterns

### Always Validate at System Boundaries

```ts
// ❌ BAD — trust the frontend
const { name, price } = req.body;
await supabase.from('products').insert({ name, price });

// ✅ GOOD — validate before use
const parsed = productSchema.safeParse(req.body);
if (!parsed.success) {
  return new Response(JSON.stringify({
    error: { code: 'VAL_001', message: parsed.error.issues[0].message }
  }), { status: 400 });
}
await supabase.from('products').insert(parsed.data);
```

### Common Validation Needs

```ts
import { z } from 'zod';

// Trim strings (prevent " admin " matching "admin")
const trimmedString = () => z.string().trim();

// UUID validation (prevent SQL injection via malformed IDs)
const uuid = () => z.string().uuid();

// Email (don't trust frontend format)
const email = () => z.string().email().toLowerCase();

// Positive amounts (prevent negative prices)
const amount = () => z.number().positive().int(); // cents, always integer

// Bounded strings (prevent 1MB inputs)
const name = () => trimmedString().min(1).max(100);
const description = () => trimmedString().max(2000);
```

## XSS Prevention

```tsx
// ❌ DANGEROUS — renders user HTML as-is
<div dangerouslySetInnerHTML={{ __html: userInput }} />

// ✅ SAFE — React auto-escapes by default
<div>{userInput}</div>

// ✅ If you MUST render HTML (rich text editor output):
import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(richTextContent) }} />
```

**Rule:** Never use `dangerouslySetInnerHTML` with unsanitized user input. React's default rendering is safe.

## SQL Injection in RPCs

```sql
-- ❌ BAD — string concatenation in SQL function
CREATE FUNCTION search_products(search_term text)
RETURNS SETOF products AS $$
  EXECUTE 'SELECT * FROM products WHERE name LIKE ''%' || search_term || '%''';
$$ LANGUAGE plpgsql;

-- ✅ GOOD — parameterized query (Supabase client does this automatically)
CREATE FUNCTION search_products(search_term text)
RETURNS SETOF products AS $$
  SELECT * FROM products WHERE name ILIKE '%' || search_term || '%';
$$ LANGUAGE sql STABLE;
-- PostgreSQL handles escaping in SQL functions — no string concatenation of EXECUTE needed
```

**Rule:** In Supabase RPC functions, use SQL or PL/pgSQL parameters directly. Never build dynamic SQL with string concatenation from user inputs unless using `format()` with `%L` (literal escaping).

## API Keys & Secrets

```
Never in code:
  ❌ const STRIPE_KEY = 'sk_live_xxx';
  ❌ Committed in .env file
  ❌ In client-side code (even NEXT_PUBLIC_ for secrets)

Always in environment:
  ✅ Deno.env.get('STRIPE_SECRET_KEY')
  ✅ process.env.STRIPE_SECRET_KEY (server only)
  ✅ Supabase Dashboard → Edge Function Secrets
```

| Key type | Client-safe? | Example |
|----------|-------------|---------|
| `NEXT_PUBLIC_*` | Yes | Supabase URL, Stripe publishable key |
| `SUPABASE_ANON_KEY` | Yes | Public, limited by RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | **NEVER** | Full admin access, bypasses RLS |
| `STRIPE_SECRET_KEY` | **NEVER** | Can charge cards |
| `RESEND_API_KEY` | **NEVER** | Can send emails as you |

## RLS Quickcheck

```sql
-- Test: can user A see user B's data?
-- Run as user A's JWT:
SET request.jwt.claims = '{"sub": "user-a-uuid"}';
SELECT * FROM orders WHERE user_id = 'user-b-uuid';
-- Expected: 0 rows (RLS blocks it)

-- NEVER test RLS with service_role client — it bypasses RLS
```

See `rls-pragmatic` for policy patterns.

## Checklist (Every Feature)

```
Authentication:
  □ Endpoint requires auth? (check JWT / session)
  □ Edge Function verifies auth.uid() before proceeding?

Authorization:
  □ RLS policy exists for the table?
  □ Can user A access user B's data? (test with different JWTs)
  □ INSERT and UPDATE policies match? (INSERT/UPDATE parity)

Input Validation:
  □ All inputs validated with Zod (server-side)?
  □ String lengths bounded? (prevent 1MB payloads)
  □ Numbers in valid range? (no negative prices)
  □ UUIDs validated? (prevent SQL injection via IDs)
  □ File uploads checked? (type, size, content — not just extension)

Secrets:
  □ No API keys in code?
  □ No secrets in NEXT_PUBLIC_* variables?
  □ service_role key only in Edge Functions / server?

Observability (Security Events):
  □ Auth failures tracked? trackEvent('auth.failed', { reason }) — NOT including email/password
  □ Permission violations tracked? trackEvent('auth.permission_denied', { resource, userId })
  □ Rate limit hits tracked? trackEvent('rate_limit.hit', { endpoint })
  □ Generic error message to user + detailed reportError() server-side (never expose internals)

Common Attacks:
  □ No dangerouslySetInnerHTML with unsanitized input? (XSS)
  □ No dynamic SQL from user input without format()? (SQL injection)
  □ Webhook signatures verified? (replay prevention)
  □ Prices/amounts from DB, not frontend? (price manipulation)
  □ Rate limiting on auth endpoints? (brute force)
```

## Rules

- **Never trust the frontend for security-critical operations** — validate auth, payments, and sensitive data server-side. Client validation is UX only
- **RLS on every user-data table** — document exceptions (e.g., append-only audit tables)
- **Zod at system boundaries** — validate all external input
- **No secrets in client code** — not even in NEXT_PUBLIC_
- **Avoid `dangerouslySetInnerHTML` with user content** — sanitize with DOMPurify. Trusted content (your own static HTML) is fine
- **No service_role in client** — server/Edge Functions only
- **Parameterized queries only** — no string concatenation SQL
- **Test RLS as the user** — never with admin/service_role client
- See also: `cookie-security` for auth token storage
- See also: `payment-security` for Stripe-specific security
- See also: `rls-pragmatic` for RLS policy patterns
- See also: `data-privacy` for GDPR compliance
- See also: `error-sanitization` for safe error messages
- See also: `observability-developer-workflow` for security event tracking patterns
