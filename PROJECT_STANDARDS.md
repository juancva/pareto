# Project Standards (this repo: Next.js + Supabase + Expo monorepo)

The single source of truth for HOW to build IN THIS STACK. Universal principles live in the
user-level `standards` skill; this document is the concrete mechanism. When a rule here has a
universal reason, that reason is in `standards` (don't duplicate it; cross-reference).

Load the relevant reference doc(s) before implementing or reviewing:

| Domain | When to load |
|---|---|
| [Database](docs/standards/database.md) | Migrations, DDL, RPC bodies, indexes, function security (search_path), counts, soft-delete, triggers, naming-data-model |
| [Supabase RPC/RLS](docs/standards/supabase-rpc-rls.md) | Writing an RPC, RLS policies, data-api grants, response envelopes, realtime channels + RSC boundary, session/proxy.ts, getUser vs getClaims |
| [Backend layers](docs/standards/backend-layers.md) | Choosing RPC > Edge > Route Handler > Server Action; webhooks (always Edge if mobile exists); edge-function patterns; mutation routing |
| [Frontend UI](docs/standards/frontend-ui.md) | Building web UI: shadcn/Base UI, design-system tokens, modal/sheet/drawer, forms, tables, pagination UI, navigation, marketing, a11y |
| [Data fetching](docs/standards/data-fetching.md) | 3-tier RSC/Hybrid/Client, queryOptions factory, entity-hook SSoT, HydrationBoundary, nuqs SSoT, cache tiers |
| [Mobile](docs/standards/mobile.md) | Expo Router, NativeWind/reusables, mobile auth, offline sync, RN review checklist, cross-platform parity, sync-env |
| [Observability & logging](docs/standards/observability-logging.md) | lib/logging + lib/observability, sanitizer, error taxonomy, correlation IDs, health checks |
| [Testing tooling](docs/standards/testing-tooling.md) | Vitest/Playwright/pgTAP/MSW setup, RLS two-layer tests, test-user @example.com, factories, the test:* scripts |
| [Integrations](docs/standards/integrations.md) | Stripe mechanism, AI provider (Vercel AI SDK + OpenRouter + latest Claude), email/Resend |
| [Monorepo conventions](docs/standards/monorepo-conventions.md) | Workspace structure, @repo/* scope, turbo, platform-package-rules, env-management, tsconfig, typescript strictness |

## How this document relates to the rest of the config

- **Edit-time guard rules** (`.claude/rules/*` with `paths:`) stay as deterministic nets; their
  content is mirrored here. The rule fires on file edits; this document is the explanation + pattern.
- **AGENTS.md** keeps facts (routes, commands, proxy.ts) + 1-line policy anchors; the HOW is here.
- **Runbooks/procedures** live in `docs/operations-sop/`, not here.
- **WHY/WHAT** (domain, decisions) live in `docs/` + `GLOSSARY.md` + ADRs.
