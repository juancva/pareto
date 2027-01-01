---
name: start-here
description: Creates a new project from this template and leaves it running locally. Use when someone wants to start a project, a fork or a clone of Pareto.
---

Run this in the template repo.

1. Ask for the project name in kebab-case, the name that people will see, the support email, the logo, whether the customers are people or only companies, whether to create a private GitHub repo and which account or organization owns it. The names must come from the person: with nobody to ask, stop. The visible name, the support email and the logo can be "later": keep the ones of the template and say in the report that the first production build fails until they change.
2. Run `./scripts/create-project.sh <name>`, with `--owner=ACCOUNT` for the chosen owner or `--no-github` for local only. If it stops, report its error; do not work around it.
3. In the new project, apply the name, the support email and the logo with the table in `DESIGN.md`. If the customers are only companies, apply "The word" of `docs/fork-guide.md`. Then run `pnpm install`, and `pnpm dev:start` in the background.
4. Log in at the printed address with a test user of `docs/operations-sop/local-setup.md`, and run `pnpm typecheck`.
5. Report the address and what comes next: open the project and ask for the skill `make-it-yours`. With GitHub, give the owner the command `bash scripts/setup-security.sh` to run in the project: only they choose those settings.
