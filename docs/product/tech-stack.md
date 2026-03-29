---
ID: PROD-002
TITLE: Tech Stack
AI_CONTEXT: Load when evaluating technology choices, integration phases, or deciding which libraries and services to use. Covers all technologies from core framework to AI, organized by phase.
DEPENDENCIES: []
TECH: [domain]
---

# Tech Stack

> **Ubicación canónica:** `docs/product/tech-stack.md` — también accesible como `agent-os/product/tech-stack.md` (symlink usado por `/shape-spec` y `/plan-product`).

Technologies used (or planned) in the Pareto boilerplate. Organized by category with integration phase.

## Core Framework

| Technology                   | Purpose                                                                                         | Phase   |
| ---------------------------- | ----------------------------------------------------------------------------------------------- | ------- |
| **Next.js 16** (App Router)  | Full-stack React framework. Server Components, Route Handlers, proxy.ts for session management. | Current |
| **React 19**                 | UI library. Server Components, `use()`, Actions.                                                | Current |
| **TypeScript** (strict mode) | Type safety across the entire codebase.                                                         | Current |
| **pnpm**                     | Package manager (lockfile enforced).                                                            | Current |

## Database & Backend

| Technology                    | Purpose                                                                                     | Phase   |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ------- |
| **Supabase**                  | Auth, PostgreSQL database, Storage, Realtime, Edge Functions. Primary backend-as-a-service. | Current |
| **PostgreSQL** (via Supabase) | Database with RLS, triggers, pg_cron, pgmq (queues), full-text search (tsvector).           | Current |

## UI & Styling

| Technology                        | Purpose                                                                                | Phase   |
| --------------------------------- | -------------------------------------------------------------------------------------- | ------- |
| **Tailwind CSS**                  | Utility-first CSS with semantic design tokens (bg-background, text-foreground).        | Current |
| **shadcn/ui** (radix-vega, OKLCH) | Foundational component library. Install via CLI, customize via props/cn().             | Current |
| **Supabase UI**                   | Pre-built blocks (auth forms, chat, file dropzone, avatar stack, infinite query hook). | Phase 1 |

## Data & State Management

| Technology                 | Purpose                                                                                   | Phase   |
| -------------------------- | ----------------------------------------------------------------------------------------- | ------- |
| **React Query** (TanStack) | Server state: data fetching, caching, optimistic updates, infinite queries.               | Phase 1 |
| **Zod**                    | Schema validation — SSoT for frontend + backend validation (forms, API inputs, env vars). | Phase 1 |
| **nuqs**                   | Type-safe URL search params state management (filters, pagination, tabs, sort).           | Phase 1 |

## Email

| Technology      | Purpose                                                                          | Phase   |
| --------------- | -------------------------------------------------------------------------------- | ------- |
| **Resend**      | Transactional email delivery (welcome, password reset, receipts, notifications). | Phase 1 |
| **React Email** | Email templates in JSX. Better DX than raw HTML. Integrates with Resend.         | Phase 1 |

## Payments

| Technology | Purpose                                                                                                    | Phase   |
| ---------- | ---------------------------------------------------------------------------------------------------------- | ------- |
| **Stripe** | Subscriptions, one-time payments, Connect (marketplace payouts), webhooks. All amounts in cents (integer). | Phase 1 |

## Monitoring & Logging

| Technology                 | Purpose                                                                                                                                                                                                                      | Phase   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **PostHog**                | Primary observability — error tracking, product analytics, session replay, feature flags, A/B testing, surveys, LLM analytics. Single SDK for frontend + server-side. MCP server for AI-assisted debugging with Claude Code. | Current |
| **Sentry**                 | Phase 2 complement — deep error debugging (distributed tracing, advanced breadcrumbs, cron monitoring, uptime checks). Add when a forked app reaches production with real users.                                             | Phase 2 |
| **4-table logging system** | `system_logs` (debug), `audit_logs` (trazabilidad), `analytics_events` (metrics), `integration_logs` (webhooks/APIs). PostHog + system_logs = dual fallback.                                                                 | Phase 1 |

### Logging decision rule

| Question                                | Table              |
| --------------------------------------- | ------------------ |
| Want metrics/product analytics?         | `analytics_events` |
| Want debug/errors/warnings?             | `system_logs`      |
| Want accountability/legal/traceability? | `audit_logs`       |
| Want to track external integrations?    | `integration_logs` |

## Testing

| Technology               | Purpose                                                                               | Phase   |
| ------------------------ | ------------------------------------------------------------------------------------- | ------- |
| **Vitest**               | Unit + integration tests. Fast, Jest-compatible API, native TypeScript/ESM.           | Phase 1 |
| **Playwright**           | E2E browser testing. Cross-browser, reliable, built-in assertions.                    | Phase 1 |
| **Vercel Agent Browser** | AI-assisted E2E testing for complex flows. Uses AI to navigate and test like a human. | Phase 1 |
| **TestSprite**           | AI-assisted E2E testing alternative. Evaluate vs Agent Browser per flow.              | Phase 1 |

### Testing strategy

- **Unit:** Functions, hooks, utilities, business logic (Vitest)
- **Integration:** Multi-part flows — API + DB, hooks + components (Vitest)
- **Regression:** Existing tests re-run after every change in CI to detect breakage
- **E2E:** Critical user flows (Playwright for deterministic, AI agents for complex/exploratory)

## Communications

| Technology | Purpose                                                                                                 | Phase   |
| ---------- | ------------------------------------------------------------------------------------------------------- | ------- |
| **Twilio** | SMS: 2FA backup channel, order notifications, appointment reminders. Template system shared with email. | Phase 1 |

## Maps & Location

| Technology          | Purpose                                                                                                                                        | Phase   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| **Google Maps API** | Searchbox with autocomplete (address input), maps with pins, distance calculation. Used by marketplaces, real estate, logistics, booking apps. | Phase 1 |

## AI

| Technology             | Purpose                                                                                                               | Phase   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- | ------- |
| **OpenRouter**         | Provider-agnostic AI gateway. Single API for OpenAI, Anthropic, Google, etc. No vendor lock-in. Easy model switching. | Phase 3 |
| **Vercel AI SDK**      | Streaming AI responses, chat UI, tool calling. Integrates with OpenRouter.                                            | Phase 3 |
| **Vercel AI Elements** | Pre-built AI chat UI components.                                                                                      | Phase 3 |

## Internationalization

| Technology    | Purpose                                                                                             | Phase   |
| ------------- | --------------------------------------------------------------------------------------------------- | ------- |
| **next-intl** | Multi-language support. URL strategy: `/en/dashboard`, `/es/dashboard`. Default: English + Spanish. | Phase 3 |

## Theming

| Technology      | Purpose                                                                   | Phase   |
| --------------- | ------------------------------------------------------------------------- | ------- |
| **next-themes** | Dark mode with `defaultTheme="system"`. CSS variables + `dark:` variants. | Current |
