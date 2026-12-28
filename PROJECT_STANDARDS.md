# Project Standards (this repo: Next.js + Supabase monorepo)

The single source of truth for HOW to build IN THIS STACK. Universal principles live in the
user-level `standards` skill; this document is the concrete mechanism. When a rule here has a
universal reason, that reason is in `standards` (don't duplicate it; cross-reference).

Load the relevant reference doc(s) before implementing or reviewing:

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

## How this document relates to the rest of the config

- **Edit-time guard rules** (`.claude/rules/*` with `paths:`) load when a matching file is edited. Some hold
  detail that exists only there.
- **CLAUDE.md** (also `AGENTS.md`) keeps facts (routes, commands, proxy.ts) + 1-line policy anchors; the HOW is here.
- **Runbooks/procedures** live in `docs/operations-sop/`, not here.
- **WHY/WHAT** (domain, decisions) live in `GLOSSARY.md` and `docs/adr/`.
