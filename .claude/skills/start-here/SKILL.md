---
name: start-here
description: Creates a new project from this template and leaves it running locally. Use when someone wants to start a project, a fork or a clone of Pareto.
---

Run this in the template repo: `scripts/create-project.sh` exists only there. Inside a project that already exists, follow `docs/fork-guide.md` instead.

1. Ask for the project name in kebab-case, the name that people will see, the support email, whether to create a private GitHub repo and which account or organization owns it. The names must come from the person: with nobody to ask, stop. If there is no support email yet, keep the example one and say so in the report.
2. Run `./scripts/create-project.sh <name>`, with `--owner=ACCOUNT` for the chosen owner or `--no-github` for local only. It writes to `~/code/<name>` and prints the ports of the project. If it stops, report its error; do not work around it.
3. In `~/code/<name>`, put the visible name and the support email in `supabase/functions/_shared/brand.ts`, the only place that holds them. Run `pnpm install`, then `pnpm dev:start` in the background. Plain `pnpm dev` uses another port and breaks login.
4. Log in at the printed address with a test user of `docs/operations-sop/local-setup.md`, and run `pnpm typecheck`.
5. Report the address and what comes next: `docs/fork-guide.md` in the project, from "Decide before you build". With GitHub, give the owner the command `bash scripts/setup-security.sh` to run in the project: it asks for their choices in a terminal, so you cannot run it, and you do not change those settings another way.
