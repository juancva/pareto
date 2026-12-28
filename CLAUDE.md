# CLAUDE.md

`AGENTS.md` is a symlink to this file.

## Purpose

A Next.js (App Router) and Supabase template in a Turborepo monorepo, web only, for SaaS, marketplaces, internal tools, portals, booking, CRM and e-commerce. `scripts/create-project.sh` copies it into each new project, so a shortcut taken here is copied too: existing code that breaks a standard is debt to fix, never a pattern to copy.

## Where things are

| Need                                    | Read                                                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| How to build in this stack              | [CODING_STANDARDS.md](CODING_STANDARDS.md), the index of `docs/standards/`                                                   |
| Words of the domain                     | [GLOSSARY.md](GLOSSARY.md), before you name anything                                                                         |
| Tokens, look, rebranding                | [DESIGN.md](DESIGN.md)                                                                                                       |
| Which module to imitate                 | [docs/standards/canonical-modules.md](docs/standards/canonical-modules.md), before a list, feed, form, dialog or detail view |
| Setup, release, secrets                 | `docs/operations-sop/`                                                                                                       |
| From new project to first deploy        | [docs/fork-guide.md](docs/fork-guide.md)                                                                                     |
| Supabase project refs, and which to use | [.claude/rules/supabase-project.md](.claude/rules/supabase-project.md)                                                       |

Before you write a function, hook, component or RPC, search the code for one that does it: `packages/hooks/src/`, `packages/utils/src/`, `apps/web/components/`, `supabase/migrations/`.

Until the project has its first real user, prefer a deep refactor or a better tool over a patch when it leaves the code simpler, and replace the old way completely, with no compatibility layer.

## Backend layers

**RPC > Edge Function > Route Handler > Server Action**: the simplest that fits ([backend-layers.md](docs/standards/backend-layers.md)). Never:

- a webhook in `apps/web/app/api/`; it goes in an Edge Function, so rolling back the web app does not stop it
- logic that SQL can express in a Route Handler or Server Action
- a Server Action, unless you are at least 95% sure only the web app will call it in the next 2 years

Build in this order: migration, `pnpm supabase:gen:types`, validator, hook, UI. Validators, types and hooks live in `packages/`, with one hook per entity in `packages/hooks/src/`.

An RPC returns flat snake_case, in the offset or cursor shape. An Edge Function returns `{data, error}` and an HTTP status. Exact keys: [supabase-rpc-rls.md](docs/standards/supabase-rpc-rls.md).

## Commands

```bash
pnpm dev:start         # Supabase + Next.js, with the right ports and env
pnpm typecheck && pnpm lint && pnpm test
pnpm depcruise:check   # import cycles and package boundaries
pnpm knip              # unused files, exports and dependencies
```

Which suite gates what: [testing-tooling.md](docs/standards/testing-tooling.md). A test that passes only on retry is a failure.

## Branches

`feat/*` merges into `dev`; `dev` reaches `main` only through a pull request, squash-merged when Web CI is green on that commit; then merge `main` back into `dev`. Never commit to `main`. There is no staging branch.

A branch is ready for `dev` when typecheck, lint and tests pass and the review findings that matter are fixed. One commit per task of the plan.

## Conventions

- **Imports:** `@/` inside the app, `@repo/*` across packages, never into a package's `src/` folders.
- **UI:** semantic tokens only. Named exports. `components/ui/` comes from the shadcn CLI: change it from outside, and never overwrite a file there without reading the diff ([DESIGN.md](DESIGN.md#component-rules)).
- **Comments:** none, only complete tool directives, enforced by lint. A reason goes in a name, a type or a test that fails without it.
- **Realtime:** any screen that shows data that changes is live, through Supabase Realtime. Lint rejects a read by another path. Skipping it needs the owner's approval, recorded in `packages/hooks/src/reads/exceptions.ts`.
- **Logging:** `logError()` from `apps/web/lib/logging/` in every server `catch` that handles an error. A `catch` that rethrows keeps `cause` and does not log. PostHog only through `apps/web/lib/observability/`; it is off on localhost.
- **Names:** kebab-case files, snake_case data.

## Security

- Nothing the browser says is trusted. RPCs, Edge Functions and RLS validate; hiding a button is only courtesy.
- A rule on `UPDATE` must also be on `INSERT`. Without that parity a user escalates privileges.
- One Supabase client per request on the server, never a global one, or sessions leak between users. `proxy.ts` refreshes the session; there is no `middleware.ts`.
- Every page needs a session, except the lists in `apps/web/lib/auth/routes.ts`: `PUBLIC_ROUTES` matches by prefix, `PUBLIC_AUTH_ROUTES` and `PUBLIC_FILES` exactly.
- The login redirect skips `/api`, so a route handler answers 401 by itself. Mark each one protected or public in `apps/web/tests/unit/auth/route-handler-access.test.ts`.
- Redirect targets go through `validateRedirectUrl()` (`apps/web/lib/auth/redirect.ts`). The parameter is `return-url`.
- Webhooks verify the signature and reject replays.
- Secrets never reach git.

## Issues

Specs and tickets are GitHub Issues of the `origin` repo; a ticket is a sub-issue of its spec. Triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`.

## Keeping docs true

Code explains itself: do not write docs that restate it, history or index files. A rule for building goes in the matching file of `docs/standards/`, with its reason in the same line; a domain term goes in `GLOSSARY.md`. If your change makes a doc false, fix that line in the same commit.

Sub-agents do not inherit this context: give them the standards they need by path.
