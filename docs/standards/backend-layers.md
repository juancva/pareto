# Backend layer selection

Pick the first layer that covers the need:

```
RPC  >  Edge Function  >  Route Handler  >  Server Action
```

Logic close to the data can be called from any client. A Server Action comes last because only the web app can call it.

| Case                                               | Layer                                        | Why                                                                   |
| -------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------- |
| Logic that SQL can express                         | RPC                                          | Next to the data, with no cold start                                  |
| Logic that SQL cannot express                      | Edge Function                                | One copy for every client, deployed apart from the web app            |
| Webhook                                            | Edge Function, never `apps/web/app/api/`     | Rolling back the web app does not stop it. Exemplar: `resend-webhook` |
| Scheduled job                                      | `pg_cron`, with an Edge Function when needed | One place to look                                                     |
| AI streaming, or an SDK that needs Node (Sharp)    | Route Handler                                | Full npm                                                              |
| Public endpoint (sitemap, share image)             | Route Handler                                | Edge cache                                                            |
| A form that only the web app will call for 2 years | Server Action                                | Needs 95% certainty. In doubt, an RPC or an Edge Function             |

A Server Action that only calls an Edge Function adds a hop and a cold start: call the function directly.

## Mutation routing and audit

| What changes                                                                                                                                                                                                                                                                         | Who writes the row                                                                                    | If the server fails in between                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| A role or an account status: `update_user_app_role`, `update_member_role`, `remove_organization_member`, `deactivate_user`, `reactivate_user`; an invitation to the app: `invite_to_app`, `withdraw_app_invitation`, `answer_my_invitation`                                          | The RPC, in the same transaction, because the browser can call it directly and skip any other logging | The change and its row succeed or fail together                                        |
| Another user's name or photo (`admin_update_user_profile`), the name of an organization (`update_organization_name`), an app setting or a notification flag (`update_app_setting`), the text of an email (`save_email_template_version`), a download of Users (`export_admin_users`) | The RPC, for the same reason                                                                          | Same                                                                                   |
| Anything else that goes through a Server Action or a Route Handler                                                                                                                                                                                                                   | The server code, with `logAudit()` after the change. It can add the IP address                        | The change stays and the row is lost. Accepted                                         |
| The user's own profile (`update_my_profile`)                                                                                                                                                                                                                                         | Nobody                                                                                                | A project that needs full coverage (SOC 2) adds it                                     |
| Sign-ups, sign-ins, password changes, email changes requested and done                                                                                                                                                                                                               | Triggers on `auth.sessions` and `auth.users`, so a browser can neither skip nor invent one            | The sign-in or change goes on. A row that fails leaves only a line in the Postgres log |
| A Password Pause                                                                                                                                                                                                                                                                     | `password_verification_attempt_hook`. It names the account, not who tried, because that is unknown    | The pause stays. A row that fails leaves one in `system_logs` and alerts               |

- A new RPC that changes a role, an account status, an app setting or money inserts its own row, directly into `public.audit_logs`. `log_audit_event` accepts only internal roles, so it rejects a call that started with a signed-in user.
- Write the row in one place: an RPC that inserts it has no `logAudit()` after it. No action writes an audit row from what a browser reports.
- A `signup` row is written once, when the email becomes confirmed, also for an invited person and for an account that an admin creates. A `login` row means a new session, not always a visit: entering the current password again to change an email or a password creates one too.

## Server Actions

A Server Action is a public endpoint, so it lives in `apps/web/lib/<feature>/server-actions.ts`, where a security review looks for it. Its first step, before it reads the input, is a guard from `apps/web/lib/auth/action-guards.ts`; pass it to `withAction` (`apps/web/lib/actions/with-action.ts`), which runs it first. An action that must work without a session, such as `checkShownTerms`, has no guard: declare it with `publicBecause` and the reason in `apps/web/tests/unit/auth/server-action-access.test.ts`, which fails on an action it does not know. Row security and the RPC still decide on the data.

## Webhooks

- Verify the signature and reject replays before you process anything.
- For money, access changes or work that must happen, store the event under a unique key of provider and event before you answer 200, and answer an error if storing fails, so that the provider sends it again. Mark it processed only after the work is done. Only work you can lose may be lost after the answer.
- Two deliveries can overlap, and a worker can crash after it commits: every effect must be safe to run twice.

## Edge Functions

- Take CORS headers from `corsHeaders(origin)` in `supabase/functions/_shared/cors.ts`. It answers only an exact match with `ALLOWED_ORIGINS`, and the function does not start when that list is empty, unless `ENV` is `development`.
- Create a client that carries the caller's session inside the request, never at module level, or sessions leak between users.
- A function that only the database calls starts with `refuseWithoutSecretKey()` (`supabase/functions/_shared/refuse-without-secret-key.ts`). It alerts for a wrong key, because after a rotation that forgets the Vault nobody else sees the 401, and stays silent without a key, so a stranger who only finds the address does not fill the alerts.
- Edge Functions run on Deno and cannot import from `apps/web`, so the web app imports the rate limiter from `supabase/functions/_shared/rate-limit.ts`; keep that file free of Deno APIs. The count lives in one instance and resets when it restarts: for a paid call or a code that can be guessed, count in Postgres.
- A constant that both sides need lives in `supabase/functions/_shared/`, without imports, and the package reads it from there (`storage-constants.ts`).
- A caller can invent any header with an address. `getClientIp()` in the web app trusts only `x-forwarded-for`, because Vercel overwrites it. On another host, change the header first.
