# CLAUDE.md

## Purpose

A template that `scripts/create-project.sh` copies into each new project.

## Read first

- [CODING_STANDARDS.md](CODING_STANDARDS.md) indexes `docs/standards/`: load the files that your work touches.
- [GLOSSARY.md](GLOSSARY.md): the words of the domain, before you name anything.
- [.claude/rules/supabase-project.md](.claude/rules/supabase-project.md): which Supabase project a command may touch.
- [docs/fork-guide.md](docs/fork-guide.md): from a new project to its first deploy.

## Code as context

Agents copy the code they read, so the code is the main instruction: keep only patterns worth copying, and fix one that breaks a standard instead of following it.

Pareto itself never has real users, and a project made from it has none until its first one. Until then, refactor as deep as the result needs, even a complete rewrite: "keep the change small" is no reason to stop. The result must be simpler, and it replaces the old way completely, with no compatibility layer.

## Commands

```bash
pnpm dev:start   # never `pnpm dev`: its port breaks login
pnpm typecheck && pnpm lint && pnpm test && pnpm test:functions   # before you merge into dev
```

## Branches

`feat/*` merges into `dev`; only `dev` goes to `main`, through a pull request. After it, merge `main` back into `dev`. There is no staging branch. Never commit to `main`.

One commit per task of the plan. Fix the review findings that matter before you merge into `dev`.

## Conventions

- **Backend:** the first that fits: RPC > Edge Function > Route Handler > Server Action. A webhook always goes in an Edge Function.
- **Prose:** no comments and no `COMMENT ON`. A reason goes in a name, a type or a test that fails without it. Only a vendor or platform fact that none of them can carry stays, approved by the owner in the list of its check.
- **Realtime:** a screen that shows data that changes is live. Only the owner approves an exception, in `packages/hooks/exceptions.ts`.
- **Logging:** every server `catch` that handles an error calls `logError()`; one that rethrows keeps `cause` and does not log.

## Security

- Every permission is checked in the RPC, the Edge Function or RLS; hiding a button is only courtesy.
- A rule on `UPDATE` must also be on `INSERT`, or a user escalates privileges.
- Redirect targets go through `validateRedirectUrl()` (`apps/web/lib/auth/redirect.ts`).
- Webhooks verify the signature and reject replays.

## Issues

Specs and tickets are GitHub Issues of `origin`; a ticket is a sub-issue of its spec.

## Docs

Write only what the code, a test or a check cannot say. A building rule goes in `docs/standards/` with its reason, a term in `GLOSSARY.md`. A decision goes in `docs/adr/` only when it is hard to reverse, surprising without context and a real trade-off. If your change makes a doc false, fix it in the same commit. `scripts/check-prose.mjs` limits the words of all docs together: to add, cut something else first.
