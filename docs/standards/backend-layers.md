# Backend layer selection

Pick the first layer that covers the need:

```
RPC  >  Edge Function  >  Route Handler  >  Server Action
```

Logic close to the data can be called from any client. A Server Action comes last because only the web app can call it.

| Case                                               | Layer                                        | Why                                                                   |
| -------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------- |
| Logic that SQL can express                         | RPC                                          | Row security applies, no cold start                                   |
| Logic that SQL cannot express                      | Edge Function                                | One copy for every client, deployed apart from the web app            |
| Webhook                                            | Edge Function, never `apps/web/app/api/`     | Rolling back the web app does not stop it. Exemplar: `resend-webhook` |
| Scheduled job                                      | `pg_cron`, with an Edge Function when needed | One place to look                                                     |
| AI streaming, or an SDK that needs Node (Sharp)    | Route Handler                                | Full npm                                                              |
| Public endpoint (sitemap, share image)             | Route Handler                                | Edge cache                                                            |
| A form that only the web app will call for 2 years | Server Action                                | Needs 95% certainty. In doubt, an RPC or an Edge Function             |

A Server Action that only calls an Edge Function adds a hop and a cold start: call the function directly.

## Mutation routing and audit

| What changes                                                                                                                                                                                                  | Who writes the row                                                                                    | If the server fails in between                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| A role or an account status: `update_user_app_role`, `update_member_role`, `remove_organization_member`, `deactivate_user`, `reactivate_user`                                                                 | The RPC, in the same transaction, because the browser can call it directly and skip any other logging | The change and its row succeed or fail together    |
| Another user's name or photo (`admin_update_user_profile`), the name of an organization (`update_organization_name`), an app setting (`upsert_app_setting`), a notification flag (`update_notification_flag`) | The RPC, for the same reason                                                                          | Same                                               |
| Anything else that goes through a Server Action or a Route Handler                                                                                                                                            | The server code, with `logAudit()` after the change. It can add the IP address                        | The change stays and the row is lost. Accepted     |
| The user's own profile (`update_my_profile`)                                                                                                                                                                  | Nobody                                                                                                | A project that needs full coverage (SOC 2) adds it |
| Sign-ups, sign-ins, password changes, email changes requested and done                                                                                                                                        | Triggers on `auth.sessions` and `auth.users`, so a browser can neither skip nor invent one            | Same transaction                                   |

- A new RPC that changes a role, an account status, an app setting or money inserts its own row, directly into `public.audit_logs`. `log_audit_event` accepts only internal roles, so it rejects a call that started with a signed-in user.
- Write the row in one place: an RPC that inserts it has no `logAudit()` after it. No action writes an audit row from what a browser reports.
- A `signup` row is written once, when the email becomes confirmed, also for an invited person and for an account that an admin creates. A `login` row means a new session, not always a visit: entering the current password again to change an email or a password creates one too.

## Server Actions

A Server Action is a public endpoint. Its first step, before it reads the input, is a guard from `apps/web/lib/auth/action-guards.ts`; `withAction` (`apps/web/lib/actions/with-action.ts`) runs it for you. Row security and the RPC still decide on the data.

`checkShownTerms` (`apps/web/lib/auth/check-shown-terms.ts`) has no guard on purpose: it only says whether the versions it receives are the published ones, which anyone can read, and writes nothing.

## Webhooks

- Verify the signature and reject replays before you process anything.
- For money, access changes or work that must happen, store the event under a unique key of provider and event before you answer 200, and answer an error if storing fails, so that the provider sends it again. Mark it processed only after the work is done. Only work you can lose may be lost after the answer.
- Two deliveries can overlap, and a worker can crash after it commits: every effect must be safe to run twice.

## Edge Functions

- Take CORS headers from `corsHeaders(origin)` in `supabase/functions/_shared/cors.ts`. It answers only an exact match with `ALLOWED_ORIGINS`, and the function does not start when that list is empty, unless `ENV` is `development`.
- Create a client that carries the caller's session inside the request, never at module level, or sessions leak between users.
- Edge Functions run on Deno and cannot import from `apps/web`, so three things exist twice. Change both in the same branch, and keep the signature and the security properties equal:
  - `apps/web/lib/security/rate-limit.ts` and `supabase/functions/_shared/rate-limit.ts`. The count lives in one instance and resets when it restarts: for a paid call or a code that can be guessed, count in Postgres.
  - The storage constants. A test in `packages/storage` compares them.
  - `packages/utils/src/public-id.ts` and `supabase/functions/_shared/public-id.ts`. The Deno one also takes an uppercase bare UUID, and it alone knows `file_` and `invite_`.
- The address of the caller is different on each side, because each host writes its own header and a caller can invent any other. `getClientIp()` trusts only `x-forwarded-for`, which Vercel overwrites. `rateLimitKeyFromRequest()` trusts only `cf-connecting-ip`, which Cloudflare writes in front of Supabase. On another host, change the header first. The local stack has no Cloudflare, so a local call to `resend-webhook` answers 400 unless you send that header.
