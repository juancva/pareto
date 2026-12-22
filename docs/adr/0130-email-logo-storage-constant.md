# ADR-0130: The email logo is a fixed file in Storage

Accepted, 2026-06-08.

## Context

The logo was a setting with a relative path, so real emails pointed to `localhost` and showed a broken image. An
email needs a public URL that does not depend on the web app being deployed.

## Decision

The logo is `supabase/storage/app-assets/branding/email-logo.png`, served from a public bucket. Its URL is built
from `SUPABASE_URL`. It is not a setting: the template has one brand per project. Without a base URL, the email
shows the app name as text.

## Consequences

- To rebrand, replace the file. It must be a PNG, because mail clients do not render SVG.
- With a local URL, a real email still shows a broken logo; the code warns about it.
