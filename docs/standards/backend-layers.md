# Backend layers

**RPC > Edge Function > Route Handler > Server Action**: the first that fits.

- A webhook always goes in an Edge Function, so rolling back the web app does not stop it.
- A Route Handler is for AI streaming, an SDK that needs Node, such as Sharp, or a public endpoint.
- A Server Action only when you are 95% sure that no other client will call it in the next 2 years.
- A scheduled job runs in `pg_cron`, and calls an Edge Function when SQL cannot do the work.

## Audit

Server code logs a change with `logAudit()` after it. If the server fails in between, the row is lost: accepted. A person's change to their own profile is not logged: a project that needs full coverage, such as SOC 2, adds it.

- An RPC that a browser can call and that changes a role, an account status, a setting or money inserts its own row in `public.audit_logs`: a direct call skips any other logging.
- Never write an audit row from what a browser reports.
- A `login` audit row means a new session, not a visit: entering the current password again also creates one.

## Webhooks

- Verify the signature and reject replays before you process anything.
- For money or access, store the event under a unique key of provider and event before you answer 200, and answer an error if storing fails. Mark it processed after the work, which must be safe to run twice.

## Edge Functions

- Create a client that carries a person's session per request, or sessions leak between users. The secret-key client holds no session and may be module level.
- Build a function that a signed-in person calls with `userEndpoint()`, and one that only the database calls with `databaseEndpoint()`. In the first, `refuse()` answers a database refusal: give it only the codes of your own function.
- `checkRateLimit()` counts in one instance and forgets on restart: for a paid call or a code that can be guessed, count in Postgres.
- A caller can invent any header with an address. `getClientIp()` in the web app trusts only `x-forwarded-for`, because Vercel overwrites it. On another host, change the header first.
