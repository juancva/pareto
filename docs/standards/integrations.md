# Integrations

## If you add payments or AI

- **Amount:** read the price from your database by product id. Never take an amount or a price id from the request.
- **Retries:** send an idempotency key made from the order with every call that charges, or a retry charges again.
- An AI key is a server secret, never a row of `app_settings`, which browsers can read.

## Transactional email

Send every email with `sendViaTransport()`: only it stops email to real people outside production.

The database starts an email only for a Security Notice. Its caller catches the error, so a notice that fails never undoes the change.

### Auth emails

- Supabase Auth completes a change even when the hook refuses its notification, so add the template before you turn on another one (phone, identity, MFA).
- An email change needs a link opened from each address. A person who lost the old mailbox needs an admin to change it.
- A change of address made by an admin sends no notice to the old one.

### Text that a stranger chose

An email to an unconfirmed address prints no text that a user wrote: anyone can sign up with another person's address and send their own message. Exceptions, never in a subject, button or link: an invitation names the organization and who invites; a change of address prints the new one.

### Add an email

- Only an invitation or the welcome names the app in its subject, because that person may not know it yet. No other text of an original repeats it: the sender, logo and footer already do.
- A subject of 60 characters or fewer, and a `preheader` that differs from it.
- Keep Resend click tracking off: it rewrites the link and breaks the one-time token.
- Send marketing email from another domain, so its complaints never hurt these.
