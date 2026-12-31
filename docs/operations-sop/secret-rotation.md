# Secret rotation

| Secret                      | Every                                  | Lives in                                           |
| --------------------------- | -------------------------------------- | -------------------------------------------------- |
| `SUPABASE_SERVICE_ROLE_KEY` | 90 days                                | Vercel, Vault secret `secret_key`                  |
| Supabase JWT signing keys   | 180 days                               | Supabase dashboard                                 |
| `RESEND_API_KEY`            | 90 days                                | Edge Function secrets                              |
| `SEND_EMAIL_HOOK_SECRET`    | 180 days                               | Supabase auth hook settings, Edge Function secrets |
| `RESEND_WEBHOOK_SECRET`     | 180 days, or when the endpoint changes | Resend webhook, Edge Function secrets              |
| Turnstile secret            | 180 days                               | Cloudflare, Supabase auth settings                 |
| Apple client secret         | Before 6 months, when it expires       | Supabase dashboard                                 |
| GitHub client secret        | 365 days                               | Supabase dashboard                                 |
| `POSTHOG_API_KEY`           | 90 days                                | Vercel                                             |

`SUPABASE_SERVICE_ROLE_KEY` holds a secret key, `sb_secret_...`, and a project can have several at once. Edge Functions get the list from Supabase, so skip `supabase secrets set` for this one.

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
   - Vercel: `vercel env add NAME production`, then redeploy. `preview` and `development` have their own secrets: never give them the production one.
   - Edge Functions: write `NAME=<new>` in a temporary file outside the repo with an editor, never in a command, run `pnpm -w run supabase secrets set --env-file "<absolute path>" --remote=<ref>` and delete the file.
   - Vault: `select vault.update_secret(id, '<new>') from vault.secrets where name = '<name>'`.
3. Use the feature that needs it and confirm it works. For `secret_key` in the Vault, run this, because the old key still works and hides a change that you forgot. The first query must show the time of your change. The second one runs the daily storage cleanup and returns an id: the third, with that id, must show 200. No row yet means wait, up to a minute:

   ```sql
   select name, updated_at from vault.secrets where name = 'secret_key';
   select identity_private.call_edge_function('storage-remove-leftovers');
   select status_code, error_msg from net._http_response where id = <id>;
   ```

   If the Vault keeps a key that you revoked, the function that the database calls answers 401 and leaves a row in `system_logs` that says to check `secret_key`, and an alert if the project uses PostHog. It does both at most once a minute in each running copy of the function. They come only with the next call, and the storage cleanup calls once a day and only when it has files to remove, so do not wait for them instead of this proof.

4. Revoke the old one, within 72 hours. If the secret leaked, revoke it as soon as step 3 passes.
5. Write down the date, the secret and who did it. Never the value.

`SEND_EMAIL_HOOK_SECRET` is shared by both sides, so no auth email goes out between the first change and the second. Change both within the same minute.
