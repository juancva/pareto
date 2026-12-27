# CLAUDE.md

`AGENTS.md` is a symlink to this file.

## Project Purpose

A Next.js (App Router) + Supabase template in a Turborepo monorepo, web only (ADR-0137), meant to be forked. A shortcut taken here is copied into every fork, so existing code that breaks a standard is debt to fix, never a pattern to copy.

The template itself has no production users or data. Propose a deep refactor or a better tool when it leaves the template simpler, faster or more current, and replace the old way completely, with no compatibility layer. A project made from it loses this freedom with its first real user.

Built for SaaS, marketplaces, internal tools, admin dashboards, portals, community, booking, CRM and e-commerce.

## Where things are

| Need                                | Read                                                                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| How to build in this stack          | [CODING_STANDARDS.md](CODING_STANDARDS.md), the index of `docs/standards/`                                                   |
| Words of the domain                 | [GLOSSARY.md](GLOSSARY.md), before you name anything                                                                         |
| Why it is this way                  | `docs/adr/`. Decisions are not debated again; a new one replaces an old one                                                  |
| Tokens, look, rebranding            | [DESIGN.md](DESIGN.md)                                                                                                       |
| Which module to imitate             | [docs/standards/canonical-modules.md](docs/standards/canonical-modules.md), before a list, feed, form, dialog or detail view |
| Setup, release, secrets             | `docs/operations-sop/`                                                                                                       |
| Making a project from this template | [docs/fork-guide.md](docs/fork-guide.md) or `/start-here`                                                                    |

Before you write a function, hook, component or RPC, search the code for one that does it: `packages/hooks/src/`, `packages/utils/src/`, `apps/web/components/`, `supabase/migrations/`. There is no inventory to consult or update.

## Backend layers

**RPC > Edge Function > Route Handler > Server Action**: the simplest that fits (ADR-0062, `docs/standards/backend-layers.md`). Never:

- a webhook in `apps/web/app/api/`; it goes in an Edge Function
- logic that SQL can express in a Route Handler or Server Action
- a Server Action, unless you are at least 95% sure only the web app will call it in the next 2 years

Build in this order: migration, `pnpm supabase:gen:types`, validator, hook, UI. Validators, types and hooks live in `packages/`, with one hook per entity in `packages/hooks/src/` (`docs/standards/data-fetching.md`).

**Responses:** an RPC returns flat snake_case, in the offset or cursor shape. An Edge Function returns `{data, error}` and an HTTP status. Exact keys: `docs/standards/supabase-rpc-rls.md` section 3.

## Commands

```bash
pnpm dev:start         # Supabase + Next.js, with the right ports and env
pnpm typecheck && pnpm lint && pnpm test
pnpm depcruise:check   # import cycles and package boundaries
pnpm knip              # unused files, exports and dependencies
```

Which suite gates what: `docs/standards/testing-tooling.md`. A test that passes only on retry is a failure.

## Branches

`feat/*` merges into `dev`; `dev` reaches `main` only through a pull request, squash-merged when Web CI is green on that commit; then merge `main` back into `dev`. Never commit to `main`. Migrations are never consolidated, and there is no staging branch (ADR-0147).

A branch is ready for `dev` when typecheck, lint and tests pass and the review findings that matter are fixed. One commit per task of the plan.

## Conventions

- **Imports:** `@/` inside the app, `@repo/*` across packages, never into a package's `src/` folders.
- **UI:** semantic tokens only. Named exports. `components/ui/` belongs to the shadcn CLI: do not edit it.
- **Marketing:** the first `<Image>` above the fold has `priority`.
- **Comments:** none, only complete tool directives, enforced by lint (`docs/standards/testing-tooling.md`). A reason goes in a name, a type or a test that fails without it.
- **Realtime:** any screen that shows data that changes is live, through Supabase Realtime. Lint rejects a read by another path. Skipping it needs the owner's approval, recorded in `packages/hooks/src/reads/exceptions.ts`.
- **Logging:** `logError()` from `apps/web/lib/logging/` in every server `catch` that handles an error. PostHog only through `apps/web/lib/observability/`; it is off on localhost (ADR-0022).
- **Names:** `~/.agents/skills/standards/reference/naming-conventions.md` when available: kebab-case files, snake_case data.

## Security

- Nothing the browser says is trusted. RPCs, Edge Functions and RLS validate; hiding a button is only courtesy.
- A rule on `UPDATE` must also be on `INSERT`. Without that parity a user escalates privileges.
- One Supabase client per request on the server, never a global one, or sessions leak between users. `proxy.ts` refreshes the session; there is no `middleware.ts`.
- Every page needs a session, except the lists in `apps/web/lib/auth/routes.ts`: `PUBLIC_ROUTES` matches by prefix, `PUBLIC_AUTH_ROUTES` and `PUBLIC_FILES` exactly.
- The login redirect skips `/api`, so a route handler answers 401 by itself. Mark each one protected or public in `apps/web/tests/unit/auth/route-handler-access.test.ts`.
- Redirect targets go through `validateRedirectUrl()` (`apps/web/lib/auth/redirect.ts`). The parameter is `return-url`.
- Webhooks verify the signature and reject replays.
- The target of any Supabase command is local unless the user names another. State the project and wait for a yes before anything destructive or in production.

## Keeping docs true

Code explains itself: do not write docs that restate it. Write down only what the code cannot show.

- A decision that is hard to undo: a new file in `docs/adr/`, with a title and one to three sentences: context, decision and reason.
- A rule for building: the matching file in `docs/standards/`.
- A domain term: `GLOSSARY.md`.
- If your change makes a doc false, fix that line in the same commit.

`CLAUDE.md` plus the rules without `paths:` load in every session. Keep them under 500 lines together.

Sub-agents do not inherit this context: give them the standards they need by path.

## Agent skills

### Issue tracker

Gestiona specs y tickets en GitHub Issues. Consulta [issue tracker](docs/agents/issue-tracker.md).

### Triage labels

Usa las cinco [etiquetas de triage](docs/agents/triage-labels.md) al clasificar tickets.

### Domain docs

Toda la plantilla comparte un contexto. Consulta [domain docs](docs/agents/domain.md).
