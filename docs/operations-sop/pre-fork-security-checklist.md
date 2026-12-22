# Security checklist before the first deploy

Every project made from this template goes through this once, before its first deploy to a place other people can reach. Go back to it after you pull a large template update.

| #   | Check                                                                                        | How                                                                                                         | If you skip it                                                 |
| --- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | `ALLOWED_ORIGINS` has your production origins                                                | `supabase secrets list --project-ref <ref>` shows it                                                        | Every Edge Function that a browser calls fails                 |
| 2   | `RESEND_FROM_EMAIL` uses your verified domain, in Vercel and in the function secrets         | Reset a password and look at the sender                                                                     | No email arrives                                               |
| 3   | Open signup is a decision                                                                    | `enable_signup` in the production block of `supabase/config.toml`, and the dashboard                        | Strangers can register in an invite-only app                   |
| 4   | `[remotes.production.auth.*]` has production values for confirmation, sessions and redirects | Compare with [fork-guide.md](../fork-guide.md#production)                                                   | Local values ship: no email confirmation and 24 hour sessions  |
| 5   | The hosted project has the same auth settings as that block                                  | Dashboard: Authentication. Look at redirect URLs, rate limits, password rules and OAuth providers           | The file says one thing and production does another            |
| 6   | The `app_role` and send-email hooks are on                                                   | [fork-guide.md](../fork-guide.md#connect-the-providers), [email-resend.md](../integrations/email-resend.md) | Admin logins are slower, or emails go out unbranded and capped |
| 7   | Public buckets are public on purpose                                                         | The `storage.buckets` rows in the migrations. `avatars` and `app-assets` are public                         | Anyone with the URL can see a profile picture                  |
| 8   | No development value reached production                                                      | `vercel env ls production` has no local URL, no test key and no `LOCAL_EMAIL_CAPTURE`                       | Failures that only happen in production                        |
| 9   | The seed users do not exist in production                                                    | Search `@example.com` in `auth.users`                                                                       | An admin account with a password published in this repo        |

Then run [release-checklist.md](release-checklist.md). Secrets: [secret-rotation.md](secret-rotation.md).
