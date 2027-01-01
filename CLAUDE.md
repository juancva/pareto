# CLAUDE.md

## Purpose

A template that `scripts/create-project.sh` copies into each new project.

## Read first

- [CODING_STANDARDS.md](CODING_STANDARDS.md) indexes `docs/standards/`: load the files that your work touches.
- [GLOSSARY.md](GLOSSARY.md): the words of the domain, before you name anything.
- [.claude/rules/supabase-project.md](.claude/rules/supabase-project.md): the refs of the hosted Supabase projects.
- [docs/fork-guide.md](docs/fork-guide.md): from a new project to its first deploy.

Where a skill of `.agents/skills/` differs from these files, these files win.

## Code as context

Agents copy the code they read, so the code is the main instruction: keep only patterns worth copying, and fix one that breaks a standard instead of following it.

Pareto is never finished, because every new project inherits its weak points. When you see an old version, a newer best practice, technical debt, a slow path or code that misleads an agent, fix it or propose it at any size, even a complete rewrite. "Keep the change small" is for stable products: here all data is test data.

An improvement names what gets better: a defect, a risk, speed, less code or a clearer pattern. If it names nothing, leave the code alone. The result is simpler and replaces the old way completely, with no compatibility layer.

A project made from Pareto works like this until its first real user. From then on, change only what the task needs.

## Commands

```bash
pnpm dev:start   # never `pnpm dev`: its port breaks login
pnpm typecheck && pnpm lint && pnpm test && pnpm test:functions   # before you merge into dev
```

## Branches

`feat/*` merges into `dev`. To release, `git push origin origin/dev:staging`, people test there, and a pull request takes `staging` to `main`. After it, merge `main` back into `dev`. Never commit to `staging` or `main`.

One commit per task of the plan. Fix the review findings that matter before you merge into `dev`.

## Conventions

- **Backend:** the first that fits: RPC > Edge Function > Route Handler > Server Action. A webhook always goes in an Edge Function, so rolling back the web app does not stop it.
- **Prose:** no comments and no `COMMENT ON`. A reason goes in a name, a type or a test that fails without it. Only a vendor or platform fact that none of them can carry stays, approved by the owner in the list of its check.
- **Realtime:** a screen that shows data that changes is live. Only the owner approves an exception, in the chat and before you write it, in `exceptions.ts` or `authorization-callers.ts` of `packages/hooks/`.
- **Logging:** every server `catch` that handles an error calls `logError()`; one that rethrows keeps `cause` and does not log.

## Security

- Every permission is checked in the RPC, the Edge Function or RLS; hiding a button is only courtesy.
- A rule on `UPDATE` must also be on `INSERT`, or a user escalates privileges.
- Redirect targets go through `validateRedirectUrl()` (`apps/web/lib/auth/redirect.ts`).
- Webhooks verify the signature; one that changes data rejects replays.

## Issues

Specs and tickets are GitHub Issues of `origin`; a ticket is a sub-issue of its spec.

## Docs

Write only what the code, a test or a check cannot say. A building rule goes in `docs/standards/` with its reason, a term in `GLOSSARY.md`. A decision goes in `docs/adr/` only when it is hard to reverse, surprising without context and a real trade-off. If your change makes a doc false, fix it in the same commit. `scripts/check-prose.mjs` limits the words of all docs together: to add, cut something else first.
