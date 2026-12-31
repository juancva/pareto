# Integrations

Email is built. Payments and AI are not.

## If you add payments or AI

- **Webhook:** signature, replay and repeated deliveries follow [backend-layers.md](backend-layers.md#webhooks). With Stripe in an Edge Function use `constructEventAsync`: the sync version throws in Deno.
- **Amount:** read the price from your database by product id. Never take an amount or a price id from the request.
- **Money:** store whole cents.
- **Retries:** send an idempotency key made from the order with every call that charges, or a retry charges again.
- **Keys:** live keys only in production, restricted to what each service needs. An AI key is a server secret, never a row of `app_settings`, which browsers can read.
- **AI spend:** limit the calls of each user in Postgres, because the in-memory limiter resets. The cap at the provider is in the [first deploy checklist](../operations-sop/first-deploy-checklist.md).

## Transactional email

Setup, limits and failures: [email-resend.md](../operations-sop/email-resend.md).

| Email                                                                                                                                                    | Who starts it                               | Function in `supabase/functions/` |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------- |
| Auth: sign-up code, invitation from the Supabase dashboard, recovery, magic link, reauthentication, email change, notices of a changed email or password | Supabase Auth, through the Send Email Hook  | `send-email-hook`                 |
| Welcome                                                                                                                                                  | The app, when a sign-up is complete         | `send-welcome-email`              |
| Invitation to an organization                                                                                                                            | The app, when an Owner or Org Admin invites | `send-organization-invitation`    |
| Invitation to the app                                                                                                                                    | The app, when an App Admin invites          | `send-app-invitation`             |
| Password paused                                                                                                                                          | The database, at the first pause of a count | `send-security-notice`            |

Every email leaves through `supabase/functions/_shared/send-email-transport.ts`. The web app sends none.

The database starts an email only for a Security Notice, because Supabase Auth counts the wrong passwords there and no code of ours sees them. It asks `send-security-notice` through `identity_private.call_edge_function()` once the change is saved, with the id of the Login and never an address: the function reads who receives it. Its caller catches the error, so a notice that fails never undoes the change. The same call can ask for an `alert` instead of a `notice`: it tells an operator that a part of the pause failed and sends no email. Another notice of this kind is an entry of the catalog, named also in `EMAIL_NOTICES` of that function. Any other email starts in the app or in Supabase Auth.

Who receives an email in each environment: [email-resend.md](../operations-sop/email-resend.md#set-it-up). In `email_logs` an auth email has no `user_id`, because Supabase Auth calls the hook before it commits the new user.

### Auth emails

- Supabase Auth completes a change even when the hook refuses its notification, so add the template before you turn on another one (phone, identity, MFA).
- To refuse with a reason that the person reads, answer 200 with `{error: {http_code, message}}`. Supabase Auth relays only those two, and `toAppError()` finds the message.
- With confirmations on, an email change needs a link opened from each address, because the current password is checked only in the browser. A person who lost the old mailbox needs an admin to change the address.
- A change of address made by an admin sends no notice to the old one.
- Supabase Auth can call the hook again for the same email, so each send carries an idempotency key made from `sameEmail`, and an email that is still being sent answers 503 to ask for another try. A new kind of email needs its own `sameEmail`.
- `invite` is only for invitations sent from the Supabase dashboard or `auth.admin.inviteUserByEmail`. Its text is fixed in code, `DASHBOARD_INVITATION` in `catalog.ts`, because its link lasts less than the one of an App Invitation and names no inviter. No admin can edit it.

### Text that a stranger chose

Anyone can sign up with the address of another person, so a name in an email would carry a stranger's message. The welcome email prints no text that a user wrote. Both invitations name the inviter by their confirmed address, and the one of an organization keeps its name out of the subject and unable to become a link.

Whoever invites can read the code of the invitation, because `invite_to_organization()` and `invite_to_app()` return it to them. The code alone is not enough: accepting also needs a session with the confirmed address that was invited.

### Text that an App Admin edits

Every email except the invitation from the Supabase dashboard is an Email Template: its original is in `supabase/functions/_shared/emails/catalog.ts`, and each save adds a row to `email_template_versions`.

- To send one, call `composeEmail()` (`supabase/functions/_shared/emails/compose.ts`). It reads the version in use and, when that read takes more than 1 second, the text no longer validates or the render fails, it composes the original and reports the error, so an edit never stops a password reset. An original whose own button has an address that cannot be filled goes out without that button, and the error is reported.
- When the link exists only after another call, call `prepareEmail()` before it and fill the text after, as `prepareInvitationSender()` does for both invitations. The text is then read before the link is made.
- `composeEmail()` asks for the values that only the sender knows, by type. Those that people write are in `SAMPLES_OF_WRITTEN_BY_PEOPLE` of the catalog: they cannot become a link, and the validator refuses them in a subject, under a link and in a button.
- The private link or code goes in as `secret`, never in the text: a version is stored, previewed and audited.
- `validateEmailToSave()` measures the subject with the address of the site. When a text equals the original, the Edge Function `email-templates` stores the version without text, so a later change of the original in code goes out without another save.
- A variable is plain text, `{{app_name}}`, in the subject, the text and the button; the editor only paints it. So a text that nobody changed still equals the original.
- A link is `https://`, a page of the app, saved as `{{app_url}}/login`, or exactly `mailto:{{support_email}}`. `linkProblem()` in `validate.ts` is the only rule, for the editor and the server, and the final address is checked again after the variables are filled in.
- A block that an email has once, such as its button or its code, uses `createSingleBlock()` (`apps/web/components/rich-text/single-block.ts`), with `isRequired` when the email cannot lose it.
- Import only `catalog.ts` and `validate.ts` in the web app, because `compose.ts` needs Deno, and nothing from `emails/internal/` outside its module, because only `compose.ts` checks a text before it renders it. Lint rejects both.

### Add an email

Add its entry to `catalog.ts` and send it with `composeEmail()`; the editor and the list read the catalog. `EmailLayout` (`supabase/functions/_shared/email-layout.tsx`) and the `looks` of `supabase/functions/_shared/email-styles.ts` give every email its look: no raw `<table>`, no hex, and a new color only as a look, which carries its dark color too.

- An email that an App Admin can turn off names its App Setting in `send_setting`, and a migration creates that setting. The list shows the switch, and the sender reads the setting by the same field before it sends. Without the field the switch stays on, and a tooltip says that the email is required.
- Only an invitation or the welcome names the app in its subject, because that person may not know it yet. No other text of an original repeats the name: the sender, the logo and the footer already say it.
- One button at most, a subject of 60 characters or fewer, and a `preheader` that differs from the subject.
- `action` says what the email carries: a private link, which is also printed below the button, a code, a button of its own that an App Admin can change, or none.
- `expires_in` holds how long its link or code lasts, once. `link-expiry-copy.test.ts` compares it with `supabase/config.toml` and with the SQL functions.
- Every email goes out with HTML and text. An email with only HTML looks like spam.
- Brand values come from `supabase/functions/_shared/brand.ts`, never from the database, so an email goes out when a read fails. A subject and `buildFrom()` take the name from there. The layout takes it from `emailBrand()`, where a name such as "example.app" cannot become a link.
- The logo is a public file of the web app, `apps/web/public/email-logo.png`, and its address is built from `NEXT_PUBLIC_SITE_URL`. A deploy behind Vercel protection shows it broken in its emails. Accepted.
- The font is `apps/web/public/email-font.woff2`, named in `email-styles.ts`. Apple Mail loads it; Gmail and Outlook show the system font. It needs the `Access-Control-Allow-Origin` header of `next.config.ts`.
- The text of an auth email never says whether another account exists.
- Keep Resend click tracking off: it rewrites the link and breaks the one-time token.
- Send marketing email from another domain, so that its complaints do not hurt these emails.
