# Integrations

Email is built. Payments and AI are not: the template has no code for them.

## If you add payments or AI

- **Webhook:** signature, replay and repeated deliveries follow [backend-layers.md](backend-layers.md#webhooks). With Stripe in an Edge Function use `constructEventAsync`: the sync version throws in Deno.
- **Amount:** read the price from your database by product id. Never take an amount or a price id from the request.
- **Money:** store whole cents.
- **Retries:** send an idempotency key made from the order with every call that charges, or a retry charges again.
- **Keys:** live keys only in production, restricted to what each service needs. An AI key is a server secret, never a row of `app_settings`, which browsers can read.
- **AI spend:** one key for each environment, each with a spend cap and an alert at the provider. Limit the calls of each user in Postgres, because the in-memory limiter resets.

## Transactional email

Setup, limits and failures: [email-resend.md](../operations-sop/email-resend.md).

| Email                                                                                                                        | Who starts it                               | Function in `supabase/functions/` |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------- |
| Auth: sign-up code, invitation, recovery, magic link, reauthentication, email change, notices of a changed email or password | Supabase Auth, through the Send Email Hook  | `send-email-hook`                 |
| Welcome                                                                                                                      | The app, when a sign-up is complete         | `send-welcome-email`              |
| Invitation to an organization                                                                                                | The app, when an Owner or Org Admin invites | `send-organization-invitation`    |

Every email leaves through `supabase/functions/_shared/send-email-transport.ts`. The web app sends none, and no database trigger does.

### Where an email goes

- `LOCAL_EMAIL_CAPTURE=true`: to Mailpit. Never set it in production, or users receive nothing.
- `ENV=production` in the function secrets: to the real recipient, through Resend.
- Anything else: only to `EMAIL_REDIRECT_TO`, with a warning in the log. Without that address nothing is sent and the error is `EMAIL_005`. Without `RESEND_API_KEY` it is `EMAIL_004`.

The transport writes a row in `email_logs` after each send, in the background: recipient, subject, template and provider id, never the body, a link or a token. If the row fails, the email still counts as sent. Auth emails have no `user_id` there, because Supabase Auth calls the hook before it commits the new user. Deliveries, bounces and complaints arrive at `resend-webhook` and stay in `email_events`; nothing acts on them yet.

### Auth emails

- The webhook signature, with its time window, is the only authentication of the hook, so `verify_jwt` is off for it.
- An action without a template sends nothing, logs `no_template_for_action` and answers 422. Supabase Auth completes the change even when the hook refuses a notification, so add the template before you turn on another one (phone, identity, MFA).
- To refuse with a reason that the person reads, answer 200 with `{error: {http_code, message}}`. Supabase Auth relays only those two, and `toAppError()` finds the message.
- The sign-up email carries six digits made by `create_sign_up_code`, and reauthentication the ten of Supabase Auth. Neither has a link, because a link can open in a tab that does not know the password. The six digits stop working at the third wrong try or after ten minutes.
- An email change sends two emails, and Supabase Auth names the hashes backwards: `token_hash_new` goes to the current address and `token_hash` to the new one. If one fails the hook answers 502, and a retry within five minutes repeats only that one.
- The link to the current address is what stops a stolen session from taking the account, because the current password is checked only in the browser. It needs `double_confirm_changes` and `enable_confirmations` both on. With confirmations off, as locally, both links arrive but the first one opened makes the change. A person who lost the old mailbox needs an admin to change the address.
- After a confirmed email change, the `email_changed` notification writes to the old address. A change made by an admin does not trigger it.
- The `password_changed` notification is skipped in the hour after the email is confirmed, because a sign-up saves its password then. A retry can send it twice: nothing tells a retry from a second change, and a missed notice is worse.
- The hook remembers what it sent in memory, so a retry that lands on another instance can send twice. Accepted.
- `invite` is only for invitations sent from the Supabase dashboard or `auth.admin.inviteUserByEmail`. No screen uses it.

### Welcome email

The app asks for it when the sign-up form signs the person in, and when an OAuth session starts less than five minutes after its account was created. It waits at most three seconds, and a failure is logged without stopping the sign-up.

`send-welcome-email` takes no parameters and writes only to the confirmed address of the session. It prints no text the user wrote: anyone can sign up with the address of another person, so a name in the email would carry a stranger's message. It sends nothing when `has_welcome_email` finds an earlier one or the `email_welcome_enabled` flag is off. Two requests at the same moment both pass that check, so each send carries the `Idempotency-Key` `welcome-email/<user id>`, and Resend ignores the repeats for 24 hours.

### Invitation email

`send-organization-invitation` creates the invitation as the caller, through `invite_to_organization()`. It names the inviter by their confirmed address, not by the name they typed. The organization name is text that a stranger can choose: it stays out of the subject, and its dots, slashes and at signs are broken so that no mail app turns it into a link. The code goes only in the email, never in the answer or the logs.

### Write a template

Copy `supabase/functions/send-email-hook/templates/invite.tsx` next to the function that sends yours. Wrap it in `EmailLayout` (`supabase/functions/_shared/email-layout.tsx`) and take every style from `supabase/functions/_shared/email-styles.ts`: no raw `<table>`, no hex.

- One button at most, a subject of 60 characters or fewer, and a `preview` that differs from the title.
- Send `text` with `html`, made with `render(element, { plainText: true })`. An email with only HTML looks like spam.
- Brand values come from `getBrand()`, which reads `app_settings`. The logo is a file in a public bucket, `supabase/storage/app-assets/branding/email-logo.png`, and must be a PNG, because mail clients do not render SVG. Only local loads that file by itself: upload it to each hosted project.
- The text of an auth email never says whether another account exists.
- Keep `actionUrl` as it arrives, and keep Resend click tracking off: it rewrites the link and breaks the one-time token.
- Send marketing email from another domain, so that its complaints do not hurt these emails.
