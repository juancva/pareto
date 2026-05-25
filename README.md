# Pareto

> **The AI-native full-stack template.** Next.js + Supabase + Expo, a curated coding ecosystem (199 standards, 99+ ADRs, Claude Code rules + skills), and production-grade defaults. Batteries included, AI-fluent from day one.

<!-- TODO(fork): replace this placeholder with a screenshot of your app's landing page or admin portal. -->
<!-- Suggested: 1280x720 PNG captured via `/visual-qa` or `/web-qa`. Renders inline in GitHub repo header. -->
<!-- ![Pareto screenshot](docs/qa/screenshots/landing-desktop.png) -->


**Quality bar: Staff-grade Pareto.** Staff Engineer floor (senior+ individual contributor ceiling in US tech) applied with Pareto discipline: 80% of cases with 20% of effort, but that 20% excellent. Never enterprise (no ceremony). Never junior (no slop). When you fork Pareto, you inherit that floor.

_En espanol: calidad nivel Staff Engineer aplicada con esfuerzo Pareto. Forkeas Pareto, heredas el piso._

## Why AI-native

Pareto treats AI coding assistants (Claude Code, Cursor, Codex) as first-class collaborators, not a bolt-on. The AI ecosystem is the moat:

- **199 coding standards** in `agent-os/standards/` codify HOW: backend layer selection (RPC > Edge > Route > Server Action), RLS pragmatic, response envelopes, query anti-patterns, React Native parity. Your AI reads them, you do not re-explain.
- **99 ADRs** in `docs/decisions/` lock in WHY. Past decisions never get re-debated.
- **DAC (Documentation-as-Context)** in `docs/`: `index.yml` master manifest + technical inventory as a DRY guard so AI checks before duplicating.
- **Claude Code config baked in**: project rules in `.claude/rules/` (auto-loaded by context), project skills in `.claude/skills/`, MCP servers (`shadcn`, `posthog`) wired, `CLAUDE.md` with explicit conventions.
- **Review skills cite standards by path** (`code-review`, `security-review`, `frontend-review`, `db-review`), so every finding is traceable to the rule that produced it.

Fork Pareto and your AI assistant arrives knowing your conventions on day one.

## What you get

- **Auth**: Email/password + Apple and GitHub OAuth, full account page (avatar with WebP compression, email change with OTP, password strength, active sessions, account deactivation), three-tier route protection, friendly error mapping
- **Multi-tenant from day one**: 14 tables with `organization_id` + Row-Level Security, two-tier roles (app + org), automatic org creation on signup, smart org naming
- **Security hardened**: FORCE RLS, INSERT/UPDATE policy parity, role escalation prevention, OAuth redirect whitelist, CI security scanning (CodeQL + `pnpm audit` + Dependabot + `SECURITY.md` with disclosure SLAs), Edge Function CORS hardened
- **Observability + logging**: provider-agnostic API (`reportError`, `trackEvent`, `identifyUser`), four-table logging (system, audit, analytics, integration) with append-only audit trail, PostHog ready, dev-gated by default
- **Design system**: 43 shadcn/ui components (radix-vega preset, OKLCH), semantic tokens only, dark mode that just works, DB-persisted theme preference, brand customization in the admin portal
- **Cross-platform**: Next.js 16 web + Expo SDK 55 mobile, auth parity (email/password + OAuth PKCE on both), shared packages (db, hooks, types, validators, utils, config)
- **42+ RPCs** as your API layer, **555+ tests passing** (Vitest + RTL), backend layer hierarchy enforced by standards
- **Marketing landing page** (Navbar2 + Hero10 + Footer7 + feature showcase), **admin portal** (users, audit logs, app settings, brand)

## Quick start

```bash
git clone https://github.com/juancva/pareto.git my-app && cd my-app
pnpm install
pnpm dev:start    # Docker + Supabase + Next.js on http://localhost:3000
```

Mobile (optional): `pnpm sync-env:mobile && pnpm dev:mobile`.

Full setup, env vars, monorepo layout, deploy steps, and tech stack details: [**FORK-GUIDE.md**](FORK-GUIDE.md).

## Pareto vs. alternatives

| What you need              | From scratch        | Supabase starter | Pareto                                              |
| -------------------------- | ------------------- | ---------------- | --------------------------------------------------- |
| Auth (email + OAuth)       | Build it            | Login form       | Full auth + account management page                 |
| Multi-tenant               | Retrofit later      | Not included     | Day one (RLS + roles + auto-org)                    |
| Observability              | Set up yourself     | Not included     | Provider-agnostic API + 4-table logging             |
| Security hardening         | Hope you catch it   | Basic            | 99 ADRs + CI scanning + production defaults         |
| Design system              | Install + configure | Minimal          | 43 components, dark mode, semantic tokens           |
| Testing                    | Set up yourself     | Not included     | 555+ tests passing, patterns ready                  |
| AI assistant fluency       | Re-explain weekly   | Not included     | 199 standards + DAC + Claude Code config            |
| Cross-platform             | Separate repos      | Not included     | Monorepo + auth parity (web + mobile)               |
| Time to first feature      | Weeks               | Days             | Hours                                               |

## License

MIT. See [FORK-GUIDE.md](FORK-GUIDE.md) for the full setup checklist, monorepo structure, deploy guide, and the AI ecosystem in detail.

Built on top of the [Next.js + Supabase Starter Kit](https://github.com/vercel/next.js/tree/canary/examples/with-supabase) by Vercel. Pareto extends it with multi-tenancy, security hardening, observability, testing, design system, mobile parity, and the AI-native ecosystem above.
