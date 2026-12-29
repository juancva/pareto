# Coding standards

How to build in this repository. Load the files that the work touches, before you plan, write or review it.

| File                                                       | Load it for                                                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [Database](docs/standards/database.md)                     | Migrations, RPC bodies, indexes, triggers, function security, two people editing the same row     |
| [Supabase RPC and RLS](docs/standards/supabase-rpc-rls.md) | An RPC, policies, grants, response shapes, live data, sessions and `proxy.ts`                     |
| [Backend layers](docs/standards/backend-layers.md)         | Where backend code goes, webhooks, Edge Functions, who writes the audit row                       |
| [Data fetching](docs/standards/data-fetching.md)           | `queryOptions` factories, entity hooks, prefetch and hydration, URL state, caches                 |
| [Frontend UI](docs/standards/frontend-ui.md)               | Dialogs, forms, tables, navigation, marketing pages, accessibility                                |
| [Design](DESIGN.md)                                        | Color, radius and font tokens, casing of visible text, rebranding                                 |
| [Canonical modules](docs/standards/canonical-modules.md)   | A new list, feed, form, dialog or detail view: which module to imitate                            |
| [Observability](docs/standards/observability-logging.md)   | Logging, PostHog, what must never reach a log                                                     |
| [Integrations](docs/standards/integrations.md)             | Email, and any outside provider                                                                   |
| [Monorepo](docs/standards/monorepo-conventions.md)         | Package boundaries, environment variables, TypeScript, a new package                              |
| [Testing](docs/standards/testing-tooling.md)               | Suites and what each one gates, integration tests of permissions, test data, lint and size limits |

A review checks the mechanism against these files first, then the security rules of [CLAUDE.md](CLAUDE.md), which are never a judgement call.
