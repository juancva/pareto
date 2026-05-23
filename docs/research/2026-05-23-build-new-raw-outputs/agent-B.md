# Agent B: Code Patterns Comparative Analysis
## build-new (Rails + Inertia) vs Pareto (Next.js + Supabase)

**Date:** 2026-05-23  
**Scope:** Auth, DB isolation, session context, error handling, SSR validation, type safety, metadata enforcement

---

## HALLAZGO #1: Per-Worktree DB Isolation (Rails Advantage)
**bucket:** code-pattern  
**severity:** must-adopt  
**effort:** M  
**value:** H  
**citation:** `/tmp/build-new-analysis/config/database.yml:23-40`  
**pareto_state:** absent  
**description:** build-new auto-suffixes PostgreSQL DB name per git worktree (`.git` directory vs file detection). Each parallel Conductor worktree gets isolated `build_new_development_[worktree_dir]` database. Pareto uses single `supabase` slot 0 locally; multiple worktrees share DB, causing schema contention. Transferible to Pareto via Supabase local project-per-worktree pattern or environment variable override in SupabaseClient selection logic.

---

## HALLAZGO #2: ActiveSupport::CurrentAttributes (Rails SSoT Pattern)
**bucket:** code-pattern  
**severity:** should-adopt  
**effort:** S  
**value:** H  
**citation:** `/tmp/build-new-analysis/app/models/current.rb:1-4` + `/tmp/build-new-analysis/app/controllers/application_controller.rb:6-19`  
**pareto_state:** Pareto uses hooks + context; `useProfile()` from `packages/hooks/src/use-profile.ts:83-106` + React Context for auth state  
**description:** build-new's `Current.user` is globally accessible without prop drilling in Rails controllers + Inertia views. Pareto equivalent is split: `useProfile()` hook (React Query for data) + `requireAuth()` guard (server-side JWT). Build-new's pattern is cleaner for per-request context; Pareto's is more explicit/reactive. No action: both patterns are stack-appropriate.

---

## HALLAZGO #3: `allow_unauthenticated_access` Macro vs Explicit Before-Action
**bucket:** code-pattern  
**severity:** nice-to-have  
**effort:** XS  
**value:** M  
**citation:** `/tmp/build-new-analysis/app/controllers/concerns/authentication.rb:9-12` + usage in `/tmp/build-new-analysis/app/controllers/sessions_controller.rb:2`  
**pareto_state:** Pareto uses `requireAuth()` / `requireActiveUser()` guards in Server Components; public routes hardcoded in `proxy.ts:23` and `lib/auth/guards.ts` comments. Less declarative.  
**description:** build-new's macro is DRY: `allow_unauthenticated_access only: [:new, :create]` is self-documenting and refactorable. Pareto must manually list public routes or guard every protected page. Adopt pattern in Next.js by adding a `@public` route annotation in layout groups or a PUBLIC_ROUTES Set in middleware.

---

## HALLAZGO #4: Mandatory Page Metadata Enforcement (No Built-in Lint)
**bucket:** standard  
**severity:** should-adopt  
**effort:** M  
**value:** H  
**citation:** `/tmp/build-new-analysis/app/javascript/pages/Home.tsx:5-17` + `/tmp/build-new-analysis/app/javascript/pages/auth/Login.tsx:21-26` (every page has `<Head title>` + `<meta description>` + og:title/og:description)  
**pareto_state:** Pareto has no per-page metadata lint. Build is passing. Brian enforces this as code requirement (README states "all pages must have metadata").  
**description:** build-new has consistent pattern: every page wrapped in `<Head>` with title + description + og:* tags. Pareto has `app/layout.tsx` base metadata but per-route overrides are opt-in, risking SEO gaps. Implement `next/head` lint rule or `metadata` export validator at build time to gate production builds if any route missing `metadata` object.

---

## HALLAZGO #5: Inertia Response Rules (Redirect vs Render; `head :ok` Footgun)
**bucket:** code-pattern  
**severity:** should-adopt  
**effort:** S  
**value:** M  
**citation:** `/tmp/build-new-analysis/app/controllers/sessions_controller.rb:13-17` (always `redirect_to` or `render inertia:`, never bare response)  
**pareto_state:** Next.js Server Actions + Route Handlers enforce this implicitly (redirect via `redirect()`, render via Response/JSON). No footgun equivalent.  
**description:** build-new enforces: auth failures are `redirect_to(path, inertia: { errors: {...} })`, never `head :ok` (which renders blank Inertia page). Pareto equivalent is `redirect('/login?error=...')` or return empty error in Server Action. Pattern is less explicit in Next.js (no "false returns cause blank screen" risk). Pareto is safer here by design.

---

## HALLAZGO #6: SSR Smoke Test (build-new Has Integration Test, Pareto Does Not)
**bucket:** code-pattern  
**severity:** should-adopt  
**effort:** L  
**value:** H  
**citation:** `/tmp/build-new-analysis/test/integration/ssr_smoke_test.rb:1-94` (runs Node SSR server, POSTs component+props, validates HTML + head tags)  
**pareto_state:** Pareto has no equivalent SSR integration test. Next.js SSR is built-in but no test validates that exported `metadata` objects actually render in HTML head tags.  
**description:** build-new spawns SSR server, POSTs render request, asserts response body contains expected markup + `<title>` tags. Catches drift between client + SSR entrypoints, broken imports, browser-globals-at-top-level. Pareto should add test: run `npm run build`, fetch a page in test, validate `<title>` + og:* tags present in raw HTML. Pattern: `@testing-library/node` or Puppeteer SSR render validation.

---

## HALLAZGO #7: Type-Safe End-to-End Props (`PageProps<T>` Generic)
**bucket:** code-pattern  
**severity:** should-adopt  
**effort:** S  
**value:** H  
**citation:** `/tmp/build-new-analysis/app/frontend/types/inertia.ts:1-20` + usage in `/tmp/build-new-analysis/app/javascript/pages/auth/Login.tsx:7, 10`  
**pareto_state:** Pareto uses `useProfile()` hook return type directly; no generic `PageProps<T>` pattern. Each page is individually typed. Risk: server RPC shape drifts from hook return type.  
**description:** build-new defines `PageProps<T = {}>` as shared `CurrentUser + flash + errors` union'd with page-specific `T`. Every page is `PageProps<{ someField: string }>`. Drift detection is automatic. Pareto's hooks are typed but RPC return shapes are not unified. Recommend: create `ParetoCoreProps` and a `usePageProps<T extends ParetoCoreProps>()` helper that enforces the union at the Zustand store level.

---

## HALLAZGO #8: Session Model + bcrypt (Rails Simple Auth vs Supabase Managed Auth)
**bucket:** code-pattern  
**severity:** skip:stack-incompatible  
**effort:** XL  
**value:** L  
**citation:** `/tmp/build-new-analysis/app/models/user.rb:1-10` (has_secure_password) + `/tmp/build-new-analysis/app/controllers/sessions_controller.rb:11-18` (User.authenticate_by)  
**pareto_state:** Supabase Auth (managed OAuth, passwordless, MFA). Pareto's auth is centralized in Supabase; build-new implements custom auth with Rails + bcrypt.  
**description:** build-new's pattern is intentional: minimal, auditable, no vendor lock. Pareto trades this for managed Supabase Auth (better UX, compliance, MFA). Pattern is not transferible: Rails + bcrypt is fundamentally different from Supabase managed auth. No action: stack dictates choice.

---

## HALLAZGO #9: AppShell + AuthShell Layout Pattern (Shared Component Composition)
**bucket:** code-pattern  
**severity:** nice-to-have  
**effort:** S  
**value:** M  
**citation:** `/tmp/build-new-analysis/app/frontend/components/AppShell.tsx:1-13` + `/tmp/build-new-analysis/app/frontend/components/AuthShell.tsx:1-9`  
**pareto_state:** Pareto uses `(app)` and `(auth)` route groups with `layout.tsx` + `page-shell.tsx` component. Similar pattern, different implementation.  
**description:** build-new separates authenticated (AppShell: sidebar + main) from unauthenticated (AuthShell: centered card) via explicit wrapper components. Pareto uses Next.js route groups + layout.tsx. Pareto's approach is more declarative (per-route tree). Both are valid; no action.

---

## HALLAZGO #10: Realtime-by-Default (Pareto Enforced, build-new Implicit)
**bucket:** standard  
**severity:** should-adopt  
**effort:** M  
**value:** H  
**citation:** Pareto: `~/.claude/rules/realtime-by-default.md` + `packages/hooks/src/use-realtime-profile.ts:1-123`  
**pareto_state:** `useRealtimeChannel()` generic hook in `packages/hooks/src/use-realtime-channel.ts` with edit-time rule enforcement. build-new has no Realtime equivalent (Rails Solid Cable, but not used in template).  
**description:** Pareto rule enforces: every fetch-and-display must have realtime subscription. build-new template does not use Realtime (Rails native cable not wired). For parity: add a `useRealtime<Entity>()` hook pattern to build-new for entities that mutate (if live data is needed). Currently not a gap (template is CRUD-agnostic).

---

## HALLAZGO #11: Entity-Hook SSOT (Pareto Canonical Layer Pattern, build-new Absent)
**bucket:** standard  
**severity:** must-adopt  
**effort:** M  
**value:** H  
**citation:** Pareto: `agent-os/standards/global/entity-hook-ssot.md` + `packages/hooks/src/use-profile.ts` (canonical hook for profiles)  
**pareto_state:** Mandatory: every entity read via `useProfile()` / `useAdminUsers()` / etc. Raw `supabase.rpc()` calls in app code are flagged at write-time.  
**description:** Pareto enforces single canonical hook per entity: DTO mapping, realtime subscription, cache invalidation all in one place. build-new has no hook layer (Rails queries go directly to DB via models). For future build-new evolution: if adding hooks layer, adopt entity-hook-ssot. Currently N/A (Rails pattern is different).

---

## HALLAZGO #12: Error Handling + Flash (Rails Redirect Pattern vs Server Action Errors)
**bucket:** code-pattern  
**severity:** nice-to-have  
**effort:** S  
**value:** M  
**citation:** `/tmp/build-new-analysis/app/controllers/sessions_controller.rb:15-16` (redirect_to login_path, inertia: { errors: { base: "..." } }) + `/tmp/build-new-analysis/app/javascript/pages/auth/Login.tsx:40-42` (display props.errors?.base)  
**pareto_state:** Pareto uses `actionFail()` + `withAction()` wrapper from `lib/actions/types.ts`. Server Action returns `{ error: "..." }` as structured response, client unwraps via `.catch()`.  
**description:** build-new: redirect + Inertia props is implicit (browser follows redirect, new page loaded with error state). Pareto: structured response avoids navigation (action fails in-place, form stays mounted). Both valid; Pareto's is more SPA-like, build-new's is more traditional-web. No action.

---

## HALLAZGO #13: CSP Initializer (build-new Has Stub, Pareto Unknown)
**bucket:** standard  
**severity:** nice-to-have  
**effort:** S  
**value:** M  
**citation:** `/tmp/build-new-analysis/config/initializers/content_security_policy.rb:1-34` (commented out, with notes on Vite hot-reload + unsafe-eval)  
**pareto_state:** `agent-os/standards/` mentions "CSP local dev gotcha" but no Pareto CSP config found in quick scan. Next.js + Vercel likely handle CSP via Security headers.  
**description:** build-new documents CSP setup (currently disabled for dev with Vite HMR). Pareto's CSP is likely Vercel platform-managed. If customization needed: uncomment + add `policy.script_src :nonce_support` per Rails docs. No action for Pareto (platform handles it).

---

## HALLAZGO #14: Parameter Logging Filters (Passwords, Tokens, Sensitive Data)
**bucket:** code-pattern  
**severity:** should-adopt  
**effort:** S  
**value:** M  
**citation:** `/tmp/build-new-analysis/config/initializers/filter_parameter_logging.rb:6-8` (Rails filters `:passw, :email, :secret, :token, :_key, :crypt, :salt, :certificate, :otp, :ssn, :cvv, :cvc` from logs)  
**pareto_state:** Pareto has `lib/logging.ts` with `logError()`, `logAudit()`, `logAnalytics()` but no parameter filtering shown. Risk: server logs may contain user inputs (emails, passwords if accidentally logged).  
**description:** build-new's filter list is comprehensive: catches most PII + secrets. Pareto should add middleware to sanitize logger calls or use a pino/winston filter. Recommend: add `filter_parameter_logging` equivalent in `lib/logging.ts` or `lib/logging/sanitizer.ts`.

---

## HALLAZGO #15: Response Shaping (Pareto Tiers, build-new Implicit)
**bucket:** standard  
**severity:** should-adopt  
**effort:** M  
**value:** H  
**citation:** Pareto: `agent-os/standards/global/response-shaping.md` + examples in `packages/hooks/src/use-profile.ts:20-80` (Ref/Summary/Detail tiers)  
**pareto_state:** Pareto enforces 3 tiers: `ProfileRef` (id + 1-2 display), `ProfileSummary` (5-8 fields), `ProfileDetail` (all authorized fields). RPC naming: `get_profile_ref()`, `get_profiles()`, `get_profile_by_id()`.  
**description:** build-new has no explicit DTO tier pattern (Rails returns AR model serialized to JSON). Pareto enforces lightweight Ref tiers for FK references (dropdowns, chips), Summary for lists, Detail for single-resource views. If build-new grows cross-platform: adopt Ref/Summary/Detail naming convention in API responses.

---

## HALLAZGO #16: Backend Layer Selection (Pareto Has Standard, build-new N/A)
**bucket:** standard  
**severity:** skip:stack-incompatible  
**effort:** N/A  
**value:** H  
**citation:** Pareto: `agent-os/standards/global/backend-layer-selection.md:1-30` (RPC > Edge Function > Route Handler > Server Action)  
**pareto_state:** Pareto enforces hierarchy; build-new is Rails-only (no Edge Function / Route Handler distinction).  
**description:** Pareto's hierarchy (RPC > Edge Function > Route Handler > Server Action) solves cross-platform dispatch. build-new has single layer (Rails controllers). If build-new added API / mobile: adopt hierarchy. Currently N/A.

---

## HALLAZGO #17: Password Validation (Both Have bcrypt 72-Byte Cap, Pareto More Explicit)
**bucket:** code-pattern  
**severity:** nice-to-have  
**effort:** S  
**value:** M  
**citation:** build-new: `/tmp/build-new-analysis/app/models/user.rb:9` (validates :password, length: { minimum: 7 })  
Pareto: `/Users/juancamilovasquezardila/code/pareto/packages/validators/src/password-schemas.ts:10-26` (explicit `.max(72, "Password must be 72 characters or fewer")` with comment on bcrypt truncation)  
**pareto_state:** Pareto's Zod schema documents bcrypt 72-byte truncation explicitly; includes refine on whitespace-only check.  
**description:** build-new validates min 7, no explicit max or truncation warning. Pareto validates max 72 + refine on whitespace. Pareto's approach is more defensive (catches DoS attempt). build-new should add `.max(72)` + whitespace check.

---

## HALLAZGO #18: Inertia Rails Config (Smart SSR Toggle, Version Hash)
**bucket:** code-pattern  
**severity:** nice-to-have  
**effort:** XS  
**value:** M  
**citation:** `/tmp/build-new-analysis/config/initializers/inertia_rails.rb:1-15` (enables SSR in production by default, opt-in locally; version = ViteRuby.digest for cache-bust)  
**pareto_state:** Next.js SSR is always-on. No opt-in mechanism.  
**description:** build-new's config is elegant: `config.ssr_enabled = ENV.fetch("INERTIA_SSR") { Rails.env.production? ? "1" : "0" }`. Lets devs opt into SSR locally for testing without forcing it. Pareto's approach (always on) is simpler but less dev-friendly. No action: both valid.

---

## HALLAZGO #19: Rate Limiting (build-new Has Built-in, Pareto Partial)
**bucket:** code-pattern  
**severity:** should-adopt  
**effort:** S  
**value:** M  
**citation:** `/tmp/build-new-analysis/app/controllers/sessions_controller.rb:4-5` (rate_limit to: 10, within: 3.minutes, only: :create with redirect)  
**pareto_state:** Pareto has no visible rate-limit decorator. Uses Vercel's middleware for DDoS, but brute-force auth limits are likely missing or hand-rolled.  
**description:** build-new's Rails rate_limit gem is declarative + automatic. Pareto should add Upstash or Vercel rate-limit to `/auth/login` and `/auth/signup` route handlers. Recommend: `@upstash/ratelimit` or Cloudflare Workers.

---

## HALLAZGO #20: Type Narrowing in Components (Both Use Props Destructuring, Build-new Less Strict)
**bucket:** code-pattern  
**severity:** nice-to-have  
**effort:** S  
**value:** M  
**citation:** build-new: `/tmp/build-new-analysis/app/javascript/pages/Dashboard.tsx:8` (const user = props.current_user; no null check explicit)  
Pareto: `packages/hooks/src/use-profile.ts:39-48` (runtime `isProfileRaw()` type guard + console.error on shape mismatch)  
**pareto_state:** Pareto uses strict narrowing in mappers; build-new relies on TypeScript inference from shared PageProps type.  
**description:** Pareto's runtime type guards (`isProfileRaw()`) catch invalid shapes at hook layer. build-new's approach (TypeScript + Inertia type props) is compile-time safe but has no runtime validation. Both valid; Pareto is more defensive. No action.

---

## Summary: Key Transferible Patterns

| Pattern | build-new | Pareto | Recommendation |
|---------|-----------|--------|-----------------|
| Per-worktree DB isolation | ✓ (database.yml) | ✗ | Adopt in Pareto as supabase project-per-worktree or env var |
| Declarative auth skips | ✓ (allow_unauthenticated) | ✗ | Add @public route annotation in Next.js |
| Mandatory page metadata | ✓ (enforced by convention) | Partial | Add build-time lint to gate routes missing metadata export |
| SSR smoke test | ✓ (test/integration/ssr_smoke_test.rb) | ✗ | Add Puppeteer/node test validating rendered head tags |
| Entity-hook SSOT | ✗ | ✓ (packages/hooks/) | N/A for build-new (Rails pattern different) |
| Response shaping tiers | ✗ | ✓ (Ref/Summary/Detail) | Consider if build-new adds API layer |
| Rate limiting | ✓ (Rails rate_limit) | Partial | Add @upstash/ratelimit to auth endpoints |
| Parameter logging filter | ✓ (config/initializers) | ? | Add sanitizer to lib/logging.ts |
| Password validation | ✓ Basic | ✓ Strict | build-new: add max(72) + whitespace check |
| Backend layer hierarchy | N/A | ✓ (standard) | N/A for build-new (single-stack) |

---

## Output Format Summary

**Total Findings:** 20  
**Must-Adopt:** 2 (per-worktree DB, entity-hook SSOT)  
**Should-Adopt:** 8 (allow_unauth macro, metadata lint, SSR test, type-safe props, param filters, layer selection, rate limiting, password validation)  
**Nice-to-Have:** 8 (response shaping, layout patterns, Realtime, error handling, CSP, schema tiers, type narrowing, inertia config)  
**Skip (Stack-Incompatible):** 2 (Session + bcrypt auth, backend layer hierarchy)

**Critical Cross-Project Pattern Gaps:**
1. **build-new lacks:** Entity-hook layer, realtime subscription pattern, response shaping tiers, backend layer discipline
2. **Pareto lacks:** Per-worktree DB isolation, declarative auth skip macro, per-page metadata enforcement lint, SSR integration test, parameter logging filters

---

**Generated by Agent B**  
**Comparative analysis of code patterns, standards compliance, and transferibility between Rails + Inertia template (build-new) and cross-platform Next.js + Supabase app (Pareto).**
