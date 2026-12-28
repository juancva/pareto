# Coding Standards

The single source of truth for how to build in this repo (Next.js + Supabase monorepo). Before planning,
writing or reviewing, load the topic references in § Project standards that the work touches. They are
available in any checkout.

Path-specific editing rules in `.claude/rules/` also apply.

## Project standards

| Domain                                                             | When to load                                                                                                                                             |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Database](docs/standards/database.md)                             | Migrations, DDL, RPC bodies, indexes, function security (search_path), counts, soft-delete, triggers, naming-data-model, two people editing the same row |
| [Supabase RPC/RLS](docs/standards/supabase-rpc-rls.md)             | Writing an RPC, RLS policies, data-api grants, response envelopes, realtime channels + RSC boundary, session/proxy.ts, getUser vs getClaims              |
| [Backend layers](docs/standards/backend-layers.md)                 | Choosing RPC > Edge > Route Handler > Server Action; webhooks (always Edge); edge-function patterns; mutation routing; who writes the audit row          |
| [Frontend UI](docs/standards/frontend-ui.md)                       | Building web UI: shadcn/Radix, modal/sheet/drawer, forms, tables, pagination UI, navigation, marketing, a11y                                             |
| [Design](DESIGN.md)                                                | Color, radius or font tokens, typography, casing of visible text, rebranding                                                                             |
| [Data fetching](docs/standards/data-fetching.md)                   | 3-tier RSC/Hybrid/Client, queryOptions factory, entity-hook SSoT, HydrationBoundary, nuqs SSoT, cache tiers                                              |
| [Observability & logging](docs/standards/observability-logging.md) | lib/logging + lib/observability, sanitizer, error taxonomy                                                                                               |
| [Testing tooling](docs/standards/testing-tooling.md)               | Vitest and agent-browser suites, RLS integration tests, test-user @example.com, the test:* scripts, lint and size limits                                 |
| [Integrations](docs/standards/integrations.md)                     | Email (Resend, built); Stripe and AI provider (rules only, not built)                                                                                    |
| [Monorepo conventions](docs/standards/monorepo-conventions.md)     | Most violated workspace rules, @repo/* scope, platform-package-rules, env-management, typescript strictness, new package checklist                       |
| [Canonical modules](docs/standards/canonical-modules.md)           | Before a new list, feed, form, dialog or detail view: which existing module to imitate                                                                   |

## How this file relates to the rest of the config

- **Edit-time guard rules** (`.claude/rules/*` with `paths:`) load when a matching file is edited. Some hold
  detail that exists only there.
- **CLAUDE.md** (also `AGENTS.md`) keeps facts (routes, commands, proxy.ts) + 1-line policy anchors; the HOW is here.
- **Runbooks/procedures** live in `docs/operations-sop/`, not here.
- **WHY/WHAT** (domain, decisions) live in `GLOSSARY.md` and `docs/adr/`.

## Universal principles (SSoT: user-level `standards` skill)

Portable, stack-independent discipline. The skill lives OUTSIDE this repo, so a sub-agent
reaches it by **absolute path** — this works for local review; a cloud runner cannot reach it
and falls back to the inlined anchors below + `/code-review`'s Fowler baseline.

**When running locally:** read `~/.agents/skills/standards/SKILL.md` (the router; it lists the
current reference docs and when each applies), then load the `reference/*.md` files relevant to
the diff and verify against them. Do NOT hardcode the file list here — the skill's own router is
the source of truth and may grow or shrink over time.

## Inviolable anchors (cloud-safe subset; SSoT: user-level `standards` skill)

Mirrored inline so they bind even in cloud review where the absolute paths above are
unreachable. Treat any breach as a **hard violation**, never a judgement call:

- **Authorization parity.** Keep direct table writes denied (ADR-0140). Enforce ownership and permissions
  on every exposed read and write, including both creation and updates. See [RPC and RLS](docs/standards/supabase-rpc-rls.md).
- **Least privilege, default restrictive.** Grants and policies deny by default.
- **Never trust the frontend.** All authorization/validation happens server-side (RPC/RLS),
  never in client code alone.
- **Realtime by default (MANDATORY).** Every mutable-data UI must use Supabase Realtime.
  Lint rejects a read by another path. Skipping needs the owner's approval, recorded in
  `packages/hooks/src/reads/exceptions.ts`.
- **Report once.** A catch that handles an error calls `logError()`. A catch that rethrows preserves `cause` and leaves reporting to the boundary.
- **Never commit secrets.** Keys/tokens live in env, never in the diff.
- **Stripe webhooks:** verify signature + prevent replay.

## Review order

1. **Project mechanism** — always readable (in-repo). Cite reference file + rule on any breach.
2. **Universal principles** — read via absolute path when running locally; skip only if the
   path is unreachable (cloud), where the inlined anchors + Fowler baseline cover the floor.
3. **Inviolable anchors** — always enforced, everywhere, as hard violations.
