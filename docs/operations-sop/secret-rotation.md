# Secret rotation

| Secret                      | Every                                  | Lives in                                                   |
| --------------------------- | -------------------------------------- | ---------------------------------------------------------- |
| `SUPABASE_SERVICE_ROLE_KEY` | 90 days                                | Vercel                                                     |
| Supabase JWT signing keys   | 180 days                               | Supabase dashboard                                         |
| `RESEND_API_KEY`            | 90 days                                | Edge Function secrets                                      |
| `SEND_EMAIL_HOOK_SECRET`    | 180 days                               | Supabase auth hook settings, Edge Function secrets, Vercel |
| `RESEND_WEBHOOK_SECRET`     | 180 days, or when the endpoint changes | Resend webhook, Edge Function secrets                      |
| OAuth client secrets        | 365 days                               | Supabase dashboard                                         |
| GitHub Actions secrets      | 90 days                                | Repository settings                                        |

Add a row when you add a secret.

## Rotate now, whatever the date

| Event                                                      | Within   |
| ---------------------------------------------------------- | -------- |
| It appeared in a log, a screenshot, a message or a commit  | 1 hour   |
| Someone with access left                                   | 24 hours |
| A high severity vulnerability in a package that handles it | 24 hours |

A secret that reached git is compromised even after you clean the history.

## Steps

1. Create the new secret. Keep the old one active.
2. Put it everywhere it is used:
   - Vercel: `vercel env add NAME production`, and the same for `preview` and `development`, then redeploy.
   - Edge Functions: `supabase secrets set NAME=<new> --project-ref <ref>`.
3. Use the feature that needs it and confirm it works.
4. Revoke the old one, within 72 hours. If the secret leaked, revoke it as soon as step 3 passes.
5. Write down the date, the secret and who did it, in the place your team keeps such records. Never the value.

`SEND_EMAIL_HOOK_SECRET` is shared by all sides, so no auth email goes out between the change in the auth hook settings and the one in the function secrets. Make both within the same minute. Then change it in Vercel and redeploy: until that finishes no welcome email goes out.
