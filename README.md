# Pareto

A Next.js and Supabase template to fork. It covers the 20 to 30% of features that 70 to 80% of web apps share, so a new project starts from the part that is its own.

<!-- TODO(fork): replace this file with a description of your app. -->

## What you get

- **Sign in.** Email and password, magic link and OAuth; password reset, email change, and an account page with avatar and appearance.
- **Organizations and roles.** A user can belong to several, with one role in each; the first visit creates the first one. App roles (`admin`, `standard`) and organization roles (`owner`, `admin`, `member`). Row Level Security isolates each organization in the database.
- **Admin area.** Users, audit logs, app settings and legal pages.
- **Email.** Branded auth and welcome emails through Resend, captured locally with Mailpit.
- **Logs.** System, audit, analytics and integration logs in the database. PostHog is optional.
- **File storage.** Uploads with private and public buckets.
- **Marketing page**, dark mode, and a design system on shadcn/ui.
- **Guardrails for people and AI agents.** Written standards, decision records, lint and import rules, unit, database and end-to-end tests, and a dependency audit in CI.

Not included: payments, AI features, in-app notifications and mobile apps.

## Run it

You need Node 22.18 or later, Docker running and the Supabase CLI.

```bash
corepack enable
pnpm install
pnpm dev:start    # Supabase and Next.js; it prints the address
```

Test users and troubleshooting: [docs/operations-sop/local-setup.md](docs/operations-sop/local-setup.md).

## Start a project from it

Run `/start-here` in Claude Code, or follow [docs/fork-guide.md](docs/fork-guide.md).

Before you send email to real people read [docs/integrations/email-resend.md](docs/integrations/email-resend.md): until a domain is verified, Resend reports success and delivers nothing.

## Where things are

| You want                      | Look at                                      |
| ----------------------------- | -------------------------------------------- |
| How we build here             | [PROJECT_STANDARDS.md](PROJECT_STANDARDS.md) |
| Why it is built this way      | [docs/adr/](docs/adr/)                       |
| What the words mean           | [GLOSSARY.md](GLOSSARY.md)                   |
| Look, tokens and rebranding   | [DESIGN.md](DESIGN.md)                       |
| Instructions for AI agents    | [CLAUDE.md](CLAUDE.md)                       |
| How to report a vulnerability | [.github/SECURITY.md](.github/SECURITY.md)   |

## Credits

Built on the [Next.js and Supabase starter](https://github.com/vercel/next.js/tree/canary/examples/with-supabase) by Vercel.
