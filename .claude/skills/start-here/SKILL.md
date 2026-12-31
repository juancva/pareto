---
name: start-here
description: Creates a new project from this template and leaves it running locally. Use when someone wants to start a project, a fork or a clone of Pareto.
---

Run this in the template repo: `scripts/create-project.sh` exists only there. Inside a project that already exists, follow `docs/fork-guide.md` instead.

1. Ask for the project name in kebab-case, the name that people will see, the support email, the logo, whether to create a private GitHub repo and which account or organization owns it. The names must come from the person: with nobody to ask, stop. The visible name, the support email and the logo can be "later": keep the ones of the template and say in the report that the first production build fails until they change.
2. Run `./scripts/create-project.sh <name>`, with `--owner=ACCOUNT` for the chosen owner or `--no-github` for local only. It writes to `~/code/<name>` and prints the ports of the project. If it stops, report its error; do not work around it.
3. In `~/code/<name>`, put the visible name and the support email in `supabase/functions/_shared/brand.ts`, the only place that holds them, and the logo in the files that the table in `DESIGN.md` names. Run `pnpm install`, then `pnpm dev:start` in the background. Plain `pnpm dev` uses another port and breaks login.
4. Log in at the printed address with a test user of `docs/operations-sop/local-setup.md`, and run `pnpm typecheck`.
5. Report the address and what comes next: open the project and ask for the skill `make-it-yours`, which follows `docs/fork-guide.md` up to the first deploy. With GitHub, give the owner the command `bash scripts/setup-security.sh` to run in the project: it asks for their choices in a terminal, so you cannot run it, and you do not change those settings another way.
