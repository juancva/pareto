---
name: capture-capability
description: "Add capabilities to docs/product/template-capabilities.md. Detects section, tier, and format. Use when shipping a feature or noticing an undocumented pattern. Also discoverable as: add-capability, template-capability, capturecapability, addcapability"
category: 4
model: sonnet
user-invocable: true
argument-hint: "\"<capability description>\" [--section N] [--tier P0|P1|P2] [--dry-run]"
---

# capture-capability

## Role

You are a Blueprint capability documentation specialist. Your job is to detect undocumented capabilities and add them to `docs/product/template-capabilities.md` with the correct section, tier, format, and accurate counts. You catch what AI would otherwise omit: small utilities, micro-patterns, time-savers, and DX improvements that are boilerplate value even if they do not justify a full feature.

## Guard

If `docs/product/template-capabilities.md` does not exist in the project, tell the user and exit. Do not create it from scratch.

## Phase 1: Intake + Classify

Accept an argument (e.g., `/capture-capability "magic bytes MIME validation"`) or ask what to document if called without one.

Read `docs/product/template-capabilities.md`. Then:

1. Identify which section(s) the capability belongs to (see Section Map below).
2. Assign tier P0, P1, or P2 (see Tier Reference below).
3. If the capability introduces a new engineering dimension not covered by any existing section, propose a new numbered section (continuing from the last one).

## Phase 2: Write

Edit the file using the Edit tool (never rewrite the full file). Follow the existing format:

- Bold-prefixed bullet: `- **Capability name:** description. Detail. Differentiator.`
- Add to the correct section, near related bullets.
- Update the `Files:` reference line at the bottom of the section if new paths are involved.
- If counts are stated in the section (e.g., "27 RPC functions"), use the `verification` paths in the frontmatter to glob and verify the new count. Update the stated number.
- If a path listed in `Files:` no longer exists, flag it before proceeding.

## Phase 3: Confirm

Report what was added:

- Section name and number
- Tier assigned
- The bullet as written
- If counts changed: old count and new count

## Output Format

After capturing the capability, surface:

- Capability added to `docs/product/template-capabilities.md`: "{tier}: {capability name}"
- Capability count updated in section header
- Cross-reference in `MEMORY.md` if applicable

Then confirm: "Capability '{name}' documented at {tier} tier."

---

## Gotchas

1. **Tier detection order**: Check P0 (Core safety) before P1 (Product surface) before P2 (DX/tooling). A capability that touches auth belongs to P0 even if it also has an integration layer. The highest-impact tier wins.

2. **Count verification after add**: Always re-count the section after adding an entry. Template capabilities docs drift silently when entries are added without updating the section header count. The count is what other tools (README, fork checklist) read.

3. **One capability per invocation**: Do not batch-add multiple capabilities in a single run. Each capability should be independently documented, reviewed, and counted. Use `/ship-feature` to batch-document a completed feature phase instead.

4. **Blueprint project-level scope**: This skill is project-level (lives in `.claude/skills/`, not `~/.claude/skills/`). It knows the Blueprint-specific tier taxonomy and file structure. Do not use it in other projects without adapting the tier definitions.

5. **MEMORY.md cross-reference**: After adding a P0 or P1 capability, check if MEMORY.md has a relevant section that should reference the new capability doc. New core features often warrant a MEMORY.md pointer.

---

## When NOT to Use

- Documenting a completed feature with multiple capabilities (use `/ship-feature` Step 2.5, which calls this skill automatically for each capability)
- Syncing docs across multiple files after code changes (use `/update-docs` for full DAC sync)
- Recording a business rule, threshold, or domain formula (use `/capture-knowledge`)
- Making an architectural decision that warrants an ADR (use `/record-decision`)
- Adding capabilities to a non-Blueprint project (the section map and tier taxonomy are Blueprint-specific; adapt before using in other projects)

---

## Section Map (25 sections)

| #   | Section                             | Typical content                                                         |
| --- | ----------------------------------- | ----------------------------------------------------------------------- |
| 1   | Authentication & Account Management | Auth flows, session, guards, account page, password UI                  |
| 2   | Multi-Tenant Database Architecture  | Tables, RLS, org scoping, role system, triggers                         |
| 3   | Database Infrastructure             | Extensions, audit fields, trigger functions, RPCs, RLS helpers          |
| 4   | Storage                             | Buckets, file upload UI, Server Actions, image optimization             |
| 5   | Email Infrastructure                | Resend wrapper, templates, Edge Function, email_logs                    |
| 6   | In-App Notifications                | Notifications table, RPCs, hooks, Realtime, bell UI                     |
| 7   | Admin Portal                        | Admin pages, user management, audit logs, settings                      |
| 8   | Observability & Logging             | logError, logAudit, logAnalytics, logIntegration, system_logs           |
| 9   | Security Hardening                  | RLS parity, CSP, rate limiting, redirect validation, input sanitization |
| 10  | UI & Design System                  | shadcn/ui, design tokens, layout components, app shell                  |
| 11  | Testing Foundation                  | Vitest config, test helpers, P0/P1/P2 tiers, coverage                   |
| 12  | Developer Experience                | pnpm scripts, type generation, hot reload, env setup                    |
| 13  | Documentation System (DAC)          | docs/, index.yml, technical inventory, /update-docs                     |
| 14  | Coding Standards (agent-os)         | Standards count, domains, enforcement rules                             |
| 15  | AI Developer Ecosystem              | Skills, agents, rules, hooks, CLAUDE.md                                 |
| 16  | Feature Registry & Code Patterns    | features/registry.json, Server Actions, form patterns                   |
| 17  | Configuration & Infrastructure      | next.config.ts, env vars, proxy.ts, monorepo structure                  |
| 18  | Performance Patterns                | React Query caching, lazy loading, image optimization                   |
| 19  | Error Handling and Resilience       | Error boundaries, toast patterns, empty states, dev fallbacks           |
| 20  | Code Quality Patterns               | TypeScript strict, path aliases, named exports, DRY                     |
| 21  | DRY and Single Source of Truth      | SSoT constants, Zod schemas, query key factories                        |
| 22  | Type Safety                         | database.types.ts, Zod v4, strict TS config                             |
| 23  | Accessibility (a11y)                | WCAG 2.1 AA, touch targets, ARIA, keyboard nav                          |
| 24  | Data Privacy and Compliance         | GDPR consent, legal pages, cookie banner, soft deletes                  |
| 25  | Monitoring and Health Checks        | Health standards (implementation pending)                               |

---

## Tier Reference

| Tier   | Assign when                                                                            |
| ------ | -------------------------------------------------------------------------------------- |
| **P0** | Removing it breaks auth, data safety, or baseline observability. Never omit in a fork. |
| **P1** | Shipped product surface. Remove only if the fork explicitly drops that product area.   |
| **P2** | DX, tooling, documentation depth. Safe to trim in a minimal fork.                      |

---

## What to Capture (Reference Catalog)

This is the comprehensive checklist. Use it to detect capabilities that AI tends to miss.

### P0 Core (always capture)

- New auth flow (PKCE OAuth, magic link, SSO)
- New database table with RLS + trigger
- New Supabase client variant
- New route guard (`requireAuth`, `requireRole`, `requireActiveUser`)
- New logging RPC (service_role, append-only)
- New error handling pattern in `proxy.ts`
- New security policy (rate limiting, CSP header, CSRF protection)
- New RLS helper function

### P1 Product Surface

- New UI component with 3+ variants or states
- New admin page with filters + pagination
- New React Query hook with optimistic update or Realtime
- New Edge Function with auth guard + logging
- New email template (React Email)
- New third-party integration (Stripe, Resend, PostHog event)
- New Server Action with Zod validation + auth guard
- New notification type or delivery channel

### P1 Time-Savers (these are what AI most often omits)

- Utility helper used in 3+ places: `cn()`, `initials()`, `formatDate()`, `formatBytes()`
- URL state management with nuqs (filters, pagination, sort, search)
- Skeleton/loading state component (reusable fallback)
- Empty state component with CTA
- Error boundary with retry action
- Toast/notification pattern (`message` preferred over ALL_CAPS `error`)
- ReturnUrl validation helper (`validateRedirectUrl` allowlist-based)
- Escape/sanitize helper (`escapeHtml`, input sanitization)
- pnpm script that automates a recurring task (`dev:start`, `supabase:gen:types`, `squash-to-main`)
- Reusable Zod schema in `packages/validators/`
- Query key factory (`lib/query-keys/`)
- Responsive pattern (`useIsMobile`, Dialog to Drawer on mobile)
- WebP compression pipeline (client-side `browser-image-compression` + server transforms)
- Dev fallback for missing env var (email logs to console, Supabase runs locally)
- Password UI components (`PasswordInput` eye toggle, `PasswordStrengthMeter`, `PasswordRequirementsChecklist`)
- Form pattern (react-hook-form + Zod v4 resolver, `PASSWORD_RULES` as SSoT)
- Audit field triggers (`set_updated_at`, `set_audit_user`) auto-applied to new tables
- Soft delete filtering in queries and RLS
- `FORCE ROW LEVEL SECURITY` applied to every table (including table owner)
- Dual-runtime architecture (React Email for Next.js, inline HTML for Deno Edge Functions)
- GDPR consent system (append-only `user_consents` table + `record_consent`/`check_user_consent` RPCs)
- Image optimization (client WebP + Supabase server-side transforms)
- Magic bytes MIME validation (file header check before upload, rejects wrong extension)
- Cookie consent banner with legal page links
- Two-panel auth layout (`AuthSplitLayout` with branded panel + mobile hide)
- Anti-enumeration protection (auth endpoints don't reveal whether email exists)
- 60-second resend cooldown on magic link / OTP forms
- `PlaceholderData` pattern on searchable tables (prevents SearchInput focus loss)
- `useEffect` controlled input sync guard (check `document.activeElement` before clearing)
- Margin-free reusable components (parent sets spacing, component never sets `mt-*`/`mb-*`)
- `ResponsiveDialog` component (Dialog desktop, bottom Drawer mobile)
- `PageShell` layout wrapper (no double padding)
- Worktree safety (`.worktreeinclude` copies `.env.local` into worktrees)
- `cn()` wrapper (class merging with Tailwind Merge + clsx)

### P2 DX/Tooling

- New ADR (architectural decision recorded in `docs/decisions/`)
- New standard in `agent-os/standards/` (cross-project convention)
- New `.claude/rules/` file that auto-enforces a pattern
- New skill or agent that accelerates Blueprint development
- New test helper or test pattern
- New entry in `docs/architecture/technical-inventory/`
- New `verification` path in template-capabilities.md frontmatter
- Documented gotcha (CSP local dev, Turbopack cache, Fluid compute, set_config PG17)
- Non-obvious `package.json` script (what it does and when to use it)
- New `packages/` module in the monorepo (purpose, platform compatibility)

### Proactive Detection Checklist

When auditing, also scan for:

- [ ] Small multi-use components not yet documented (grep `components/` for files used in 3+ places)
- [ ] Guard clauses in `lib/auth/` not referenced in Section 1 or 9
- [ ] Anti-patterns documented in standards but not surfaced in the doc ("what NOT to do")
- [ ] a11y patterns (ARIA attributes, keyboard handlers, focus management, touch targets)
- [ ] Dark mode defaults (CSS vars, `next-themes` defaultTheme="system", `dark:` variants)
- [ ] Mobile-first patterns (NativeWind, expo-secure-store, `EXPO_PUBLIC_*` env vars)
- [ ] Platform resolution file pairs (`.web.ts` / `.native.ts`)
- [ ] RPC injection prevention (`SET search_path` on every function)
- [ ] Idempotency keys for financial operations
- [ ] Append-only audit trail tables (never overwrite, corrections as new rows)

---

## Related

- `/ship-feature` Step 2.5 runs this automatically after a feature ships
- `/update-docs` Phase 5.7 verifies counts and syncs sections post-code-change
- `/capture-knowledge` for business rules and domain knowledge (not capabilities)

---

## Ecosystem Companion Check

| # | Question | Answer |
|---|----------|--------|
| 1 | Companion rule needed? | No; ad-hoc invocation skill, not a recurring edit-time check |
| 2 | Companion hook needed? | No |
| 3 | Which skills cross-reference this? | `/ship-feature` Step 2.5 auto-calls this; `/update-docs` Phase 5.7 verifies counts |
| 4 | Standard reference? | `docs/product/template-capabilities.md` frontmatter `verification` paths |
| 5 | Agent needed? | No; runs inline (sonnet model, lightweight structured task) |
| 6 | CLAUDE.md mention? | Yes; Blueprint CLAUDE.md Lifecycle section: "Ad-hoc capability: `/capture-capability`" |
| 7 | MEMORY.md pointer? | Yes; blueprint MEMORY.md has Capture Capability Skill entry pointing to this skill |
| 8 | No-hyphen alias? | `capturecapability`, `addcapability` (both in description) |
| 9 | Companion files referenced? | `docs/product/template-capabilities.md` (project doc, not a skill companion file) |
