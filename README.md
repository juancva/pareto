# Pareto

A Next.js and Supabase template to fork. It covers the 20 to 30% of features that 70 to 80% of web apps share, so a new project starts from the part that is its own.

## What you get

- **Sign in.** Email and password, magic link and OAuth; password reset, email change, and an account page with avatar and appearance.
- **Organizations and roles.** A user can belong to several, with one role in each; the first visit creates the first one. App roles (`admin`, `standard`) and organization roles (`owner`, `admin`, `member`). Row Level Security isolates each organization in the database.
- **Admin area.** Users, audit logs, app settings and legal pages.
- **Email.** Branded auth and welcome emails through Resend, captured locally with Mailpit.
- **Logs.** System, audit, analytics and integration logs in the database. PostHog is optional.
- **File storage.** Uploads with private and public buckets.
- **Marketing page**, dark mode, and a design system on shadcn/ui.
- **Guardrails for people and AI agents.** Written standards, lint and import rules, unit, database and end-to-end tests, and a dependency audit in CI.

Not included: payments, AI features, in-app notifications and mobile apps.

## Run it

You need Node 22.18, 24, 26 or later (dependency-cruiser refuses 23 and 25), Docker running and the Supabase CLI (version 3 to deploy).

```bash
corepack enable
pnpm install
pnpm dev:start    # Supabase and Next.js; it prints the address
```

Test users and troubleshooting: [docs/operations-sop/local-setup.md](docs/operations-sop/local-setup.md).

## Start a project from it

Run `/start-here` in Claude Code, or:

```bash
./scripts/create-project.sh <project-name>    # --no-github skips the GitHub repo
```

It needs `jq` and, for the repo, an authenticated `gh`. It copies the last commit to `~/code/<project-name>` without the paths of `.templateignore`, which only serve to make projects; gives it a name and ports that no other project under `~/code` uses; and opens a GitHub issue with what is pending before the first deploy. Then follow [docs/fork-guide.md](docs/fork-guide.md) in the new project.

Before you send email to real people read [docs/operations-sop/email-resend.md](docs/operations-sop/email-resend.md): until a domain is verified, Resend reports success and delivers nothing.

## Where things are

| You want                      | Look at                                    |
| ----------------------------- | ------------------------------------------ |
| How we build here             | [CODING_STANDARDS.md](CODING_STANDARDS.md) |
| What the words mean           | [GLOSSARY.md](GLOSSARY.md)                 |
| Look, tokens and rebranding   | [DESIGN.md](DESIGN.md)                     |
| Instructions for AI agents    | [CLAUDE.md](CLAUDE.md)                     |
| How to report a vulnerability | [.github/SECURITY.md](.github/SECURITY.md) |

## Credits

Built on the [Next.js and Supabase starter](https://github.com/vercel/next.js/tree/canary/examples/with-supabase) by Vercel.
