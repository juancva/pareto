---
TITLE: Resend Bootstrap (fork-ready transactional email)
AI_CONTEXT: Spec for `/resend-bootstrap` skill + Edge Function `send-email` + welcome email pipeline. Input for `/shape-spec`.
DEPENDENCIES:
  - .claude/skills/project-standards/reference/integrations.md
  - .claude/skills/project-standards/reference/supabase-rpc-rls.md
  - .claude/skills/project-standards/reference/backend-layers.md
  - .claude/skills/project-standards/reference/backend-layers.md
  - .claude/skills/project-standards/reference/backend-layers.md
  - .claude/skills/project-standards/reference/backend-layers.md
  - .claude/skills/project-standards/reference/supabase-rpc-rls.md
  - .claude/skills/project-standards/reference/backend-layers.md
  - .claude/skills/project-standards/reference/integrations.md
  - .claude/skills/project-standards/reference/monorepo-conventions.md
  - ~/.agents/skills/standards/reference/security-principles.md
  - .claude/skills/project-standards/reference/observability-logging.md
  - ~/.agents/skills/resend/send-email/references/supabase-edge-functions.md (source-of-truth code reference)
TECH: [supabase, resend, nextjs, deno, react-email]
---

# Resend Bootstrap Spec

## Objective

When a developer forks Pareto and adds `RESEND_API_KEY` to `apps/web/.env.local`, a single skill invocation (`/resend-bootstrap`) leaves Resend fully provisioned: domain created, DNS records returned for manual paste, Supabase Send Email Hook wired to a custom Edge Function with React Email templates, and a welcome email path separated from the confirmation email. Zero manual code edits, zero copy-paste from docs.

## User Stories

### US-1: Fork-day setup
**As a** developer who just forked Pareto
**I want to** run `/resend-bootstrap` after putting my Resend API key in `.env.local`
**So that** I get domain creation, DNS records, scaffolded Edge Function with 5 auth templates, scaffolded welcome email pipeline, and a test send, without writing code.

**AC:**
- Skill verifies `RESEND_API_KEY` exists in `apps/web/.env.local` and has full-access scope (not sending-only).
- Skill prompts for: domain (default: parsed from `NEXT_PUBLIC_SITE_URL`), region (`us-east-1` default, with EU/AP options), sender name and from-email local part (default `noreply`).
- Skill calls `resend.domains.create()` and prints DNS records (SPF, 3x DKIM CNAME, MX, optional DMARC) in a copy-paste block.
- Skill scaffolds `supabase/functions/send-email/index.ts` with StandardWebhooks signature verification and `email_action_type` switch covering: `signup`, `recovery`, `magiclink`, `invite`, `email_change`.
- Skill scaffolds 5 React Email templates in `packages/emails/` (decided in Fase 2.2 standard) using project design tokens.
- Skill scaffolds `supabase/functions/send-welcome/index.ts` + a migration that adds a trigger on `auth.users` UPDATE when `email_confirmed_at` transitions from NULL to NOT NULL, calling the welcome function via `pg_net`.
- Skill updates `supabase/config.toml` with `[auth.hook.send_email]` block pointing to the local function URL with the generated secret.
- Skill sets local secrets via `supabase secrets set --env-file supabase/functions/.env`.
- Skill prints a numbered checklist for production setup: (1) DNS records to add to your registrar, (2) deploy commands, (3) Dashboard hook configuration steps (URL + secret).
- Skill ends with a test send to a user-provided email address that exercises the signup template, verifying end-to-end.

### US-2: Override-friendly templates
**As a** developer who wants to customize the welcome email copy
**I want to** edit the React Email template directly without touching the Edge Function code
**So that** template iteration does not require redeploying functions on every copy change.

**AC:**
- Templates are pure React Email components with named props (`recipientName`, `confirmUrl`, `appName`).
- Templates use design tokens from `packages/config/tailwind/tokens.ts`, not hardcoded colors.
- Templates render and pass through `@react-email/render`; a vitest snapshot test exists per template.
- Edge Function imports templates via static import; no template content lives in the function file.

### US-3: Safe by default
**As a** Pareto maintainer
**I want to** ensure forks cannot leak secrets, send spammy welcome emails to unconfirmed users, or run inbound emails without verification
**So that** the boilerplate sets a high security floor.

**AC:**
- `RESEND_API_KEY` is validated by t3-env as `z.string().startsWith('re_')` and `server`-only (never in client bundle).
- Welcome email trigger only fires post-confirmation (UPDATE on `email_confirmed_at IS NOT NULL` from NULL), never on INSERT.
- Edge Function rejects requests without valid `webhook-signature` header (StandardWebhooks v1+).
- Confirmation links use `validateRedirectUrl()` from `lib/auth/redirect.ts` to prevent open-redirect via email.
- Edge Function logs to `webhook_logs` table (dedup on `event_id`) per `supabase/webhook-handling` standard.
- Error logs do not include the token or email body (sanitize per `global/error-sanitization`).

## In-Scope

1. `/resend-bootstrap` skill (cat 5, user-invocable, dispatches `email-specialist` agent for execution).
2. `supabase/functions/send-email/index.ts`: handles all 5 `email_action_type` values, StandardWebhooks verify, response-first pattern (200 fast then async Resend send if > 500ms).
3. `supabase/functions/send-welcome/index.ts`: separate function for post-confirmation welcome.
4. Migration `supabase/migrations/<timestamp>_welcome_email_trigger.sql`: trigger function on `auth.users` UPDATE.
5. `packages/emails/`: 5 auth templates + `Welcome.tsx`. Naming: PascalCase.tsx, default export. Tokens via inline styles from `tokens.ts`.
6. Render tests: vitest snapshots in `packages/emails/__tests__/`.
7. `webhook_logs` migration (if not already present from prior features).
8. `lib/env.ts` extension: add `RESEND_API_KEY` to server schema.
9. `supabase/config.toml` update for local Send Email Hook.
10. `docs/operations-sop/email-resend-bootstrap.md`: human-readable SOP with prod Dashboard steps + DNS provider matrix (Vercel CLI snippet, Cloudflare manual, generic instructions).
11. ADR documenting Send Email Hook adoption + welcome email separation decision.
12. CHANGELOG entry + `template-capabilities.md` update.

## Out-of-Scope (deferred to separate threads)

- DNS auto-add via Vercel CLI / Cloudflare API (skill returns records as copy-paste; auto-add is a follow-up).
- Restricted (sending-only) API key auto-generation via `resend.apiKeys.create()` for production runtime least-privilege.
- Domain verification polling (skill returns "verify status" command instead of blocking).
- Generic fork wizard for Supabase + Vercel + shadcnblocks env setup.
- Marketing email integration (this spec is transactional-only).
- Inbound email routing.
- Multi-tenant scenarios (one fork = one Resend account).
- Localization of email templates (English only in v1).

## Dependencies

- **Standards (extended/new in Fase 1+2 of meta-plan):** all listed in frontmatter `DEPENDENCIES`.
- **Existing skill reference:** `~/.agents/skills/resend/send-email/references/supabase-edge-functions.md` is the source-of-truth code reference. Builder must consult it.
- **External:** Resend account with full-access API key; Supabase project (local or remote); React Email + `@react-email/components` package (to add).
- **Project:** `lib/auth/redirect.ts`, `lib/logging/`, `packages/config/tailwind/tokens.ts` already exist and are SSoT for redirects, logging, and design tokens.

## Risks

- **DNS propagation time** (5 min to 48h) is outside skill control. Skill must NOT block on verification; print "run `resend domains verify <id>` later".
- **Region selection mistake** (e.g., picking `us-east-1` for EU users) hurts latency and GDPR positioning. Skill must prompt explicitly, not auto-select.
- **Welcome trigger firing before profile row exists** (race condition if profile created in same transaction). Mitigation: trigger reads `auth.users` only, passes `user_id` to welcome function which queries `profiles` with a short retry loop.
- **StandardWebhooks library version drift** between Deno (Edge) and Node. Pin exact version in import map.
- **Pareto monorepo path assumptions:** template path (`packages/emails/`) must be agreed in Fase 2.2 standard before scaffold runs.

## Success Metrics

- Time-to-first-test-send after `/resend-bootstrap` invocation: under 5 minutes (excluding DNS propagation).
- Manual file edits required post-skill: zero (only DNS paste + Dashboard click for prod hook).
- Confirmation + welcome emails arrive in inbox (not spam) on Gmail and a custom-domain Google Workspace inbox after DNS verified.

## Open Questions (resolve during Fase 2.2 standard creation, not blocking spec)

- `packages/emails/` vs `apps/web/emails/`? Recommend `packages/emails/` for cross-platform (mobile can reuse rendered HTML). Decided in `frontend/transactional-email-templates.md` standard.
- Use `resend.apiKeys.create()` to generate a sending-only key for the Edge Function runtime, or reuse the full-access key? Recommend generating restricted key (least privilege); deferred to follow-up thread to keep v1 scope tight.
