# ADR-0133: `standards` skill system (kill agent-os, migrate to progressive-disclosure skills)

- **Status:** ACCEPTED (Phase A + Phase B complete 2026-06-12: skills are SSoT and auto-register; agent-os tree, 5 dead commands, and `~/.claude/agent-os` deleted under a green coverage-map gate; 4 orphans absorbed pre-deletion)
- **Date:** 2026-06-11 (drafted/audited); 2026-06-12 (Phase B executed, status flipped to ACCEPTED)
- **Scope this pass:** Pareto repo + user-level `~/.claude/CLAUDE.md`. NOT the other ~12 ecosystem repos.
- **Owner:** juancva
- **Type:** tooling / steering-architecture migration (not a product feature)

> This document is BOTH the definitive plan AND a self-contained handoff. The §10 audit was
> executed on 2026-06-11 (verdict: NO-GO as originally written; GO after the patches now merged
> into this doc). §13 is the decision log from the owner interview; it is binding.

---

## 0. Prerequisites before launching Phase A

1. **Merge worktree `trees/realtime-rsc-boundary` into `dev` FIRST** (13 commits, verified
   genuinely unmerged). It rewrites realtime standards/patterns that Phase A will classify
   (`realtime-by-default.md`, canonical-module-patterns, foundations axis). Numbering resolved
   at merge (2026-06-11): the realtime ADR keeps **0132** (cross-referenced in its branch's
   standards/rules/GLOSSARY.md); this doc was renumbered from 0132 to **0133** (the cheap move).
2. **Roadmap rows created** (done 2026-06-11, `docs/product/roadmap-ideas.md` Meta section):
   "ADR corpus audit (post agent-os migration)" and "Portable `/standards-migration` skill".
3. **Run `/doctor`** and check the skill-description budget (see §2 risk note) before tuning
   the new skills' descriptions.

## 1. Problem / motivation

Three real pains, in priority order:

1. **Activation, not content.** `agent-os/standards/` holds 209 curated convention files,
   but they were never auto-loaded; the user had to run `/inject-standards` manually every
   session. The value is the content; the friction is the machinery.
2. **CLAUDE.md bloat.** User (102 lines) + project CLAUDE.md carry HOW-content that loads on
   every request regardless of relevance (instruction-budget waste; staleness poisons context).
   Source: Matt Pocock "What is an AGENTS.md file" / "Progressive Disclosure".
3. **Code-as-context.** AI copies the codebase over any steering. Steering quality only matters
   if it is findable at the right moment AND the code itself is exemplary. We want the standards
   to be the curated, intent-activated source of truth, sharpened to code-as-context (good/bad
   example + one line of why), not a dumping ground. Source: Matt Pocock "Is Code Cheap".

## 2. Core decision

Replace the agent-os standards machinery with a **two-skill, progressive-disclosure system**,
where **skills are the single source of truth (SoT)** and everything else points INTO them.

Skills auto-invoke from their `description` (this is what fixes pain #1). A light pointer in
CLAUDE.md is the "double anchor" (Matt) that raises pickup probability.

### Verified facts (load-bearing; re-verified 2026-06-11 against live docs)

Official docs (https://code.claude.com/docs/en/skills.md, line 110), verbatim:

> "When skills share the same name across levels, enterprise overrides personal, and personal overrides project."

Therefore: **personal (user) overrides project; only the winner loads; same-name = NO merge.**
The two-name design (`standards` + `project-standards`) is valid. CLAUDE.md and `.claude/rules/`
DO merge across levels; skills do not.

Two additional facts from the same doc that the original draft missed:

- **Skills support `paths:` frontmatter** (same glob format as path-specific rules): the skill
  auto-loads only when working with matching files. Available as a tool, but D1 (§13) keeps
  edit-time guards as rules anyway.
- **Description budget risk:** skill descriptions share a budget of ~1% of the context window;
  with this user's volume (28 user skills + 24 project skills + ~80 plugin skills) descriptions
  get shortened or dropped, which degrades exactly the auto-invocation this plan depends on.
  Mitigation: `/doctor` check (§0.3) + `skillOverrides: "name-only"` for low-priority skills +
  put the key use case first in the new skills' descriptions.

## 3. Architecture — the layers

| Layer | Name | Holds | SoT? |
|---|---|---|---|
| **User skill** | `standards` | HOW universal + engineering philosophy (code-as-context, software entropy, Ousterhout deep modules, fundamentals, security/fintech *principles*, git process, testing philosophy, architecture vocabulary) | ✅ SoT (portable to all repos) |
| **Project skill** | `project-standards` | HOW stack-specific (Supabase RPC/RLS, Next.js, shadcn, react-query, monorepo, proxy.ts, pagination, testing *tooling*: vitest/playwright/chrome-agent/testsprite) | ✅ SoT (Pareto only) |
| **Rules** | `.claude/rules/*` (27) | **Two-tier fate (D1/D2):** ~15 edit-time guards + `supabase-project.md` SURVIVE as `paths:` rules (content also copied into skills; the rule keeps deterministic activation). The remaining rules are absorbed and rewritten as thin pointers, deletable after the coverage map verifies. | guards: ✅ stay / rest: ❌ → point to skill |
| **CLAUDE.md** | user + root + `apps/web` + `apps/mobile` | Always-on behavior + **1-line policy anchors (§13 D5-D16)** + facts + pointers. Merge across levels (monorepo). | ❌ pointers + policy lines |
| **docs/ + GLOSSARY.md** | DAC | WHAT/WHY (domain, features, ADRs) **+ runbooks/SOPs (D3)**. GLOSSARY.md keeps arch-vocab pointer. | ❌ other layer |
| **agent-os** | plugin + `agent-os/` + `~/.claude/agent-os/` ref + machinery | **DELETED.** Content migrated to skills/docs per taxonomy. | 🗑️ |

### Naming

`standards` (user) + `project-standards` (project). Distinct names → coexist, both auto-invoke.
No name collision with any existing user/project/plugin skill (verified 2026-06-11).

## 4. The content-split rule: **principle → user, mechanism → project**

Split by **abstraction level, not topic**. Each source file is read whole and classified by
level. A single agent-os file is frequently **SPLIT in two**:

| Universal principle (→ `standards` user) | Stack mechanism (→ `project-standards`) |
|---|---|
| Never trust frontend; writes go through a validated server boundary | On Supabase = Postgres RPC (SECURITY DEFINER, SET search_path); hierarchy RPC > Edge > Route Handler > Server Action |
| Least privilege; RLS INSERT/UPDATE parity (principle) | RLS policy patterns, `function-security` search_path, `data-api-grant` |
| Money as integer/DECIMAL never float; idempotency keys | Stripe webhook signature/replay/amount specifics |
| Mutable-data UI reflects server state (realtime principle) | Supabase Realtime channels, RSC boundary primitives |
| Accent-insensitive search by default | `immutable_unaccent()` + functional GIN indexes |
| Cursor-vs-offset pagination decision | `DataTablePagination` / `CursorPagination`, keyset on `created_at DESC, id DESC` |

**Second split axis (added by audit, the one the draft missed): policy vs mechanism.**
A MANDATORY policy that must apply whenever code is written (even if no skill fires) keeps a
**1-line anchor in CLAUDE.md**; only its HOW migrates to the skill. Per-policy decisions: §13.

**AI-provider resolution (D15):** the old `integrations/ai-provider.md` contradiction is
resolved as: **Vercel AI SDK as the library** (streaming, tool calls, React hooks) **+
OpenRouter as the default gateway/provider** (`@openrouter/ai-sdk-provider`) **+ latest Claude
models as default**. They compose; they never competed. The `gpt-4o-mini` default is dead.

The `standards` skill `description` must enumerate domains (code, UI, tests, queries, security,
technical decisions) so auto-invocation fires beyond just "writing code."

## 5. The routing taxonomy (amended by audit)

Every instruction in every source routes to **exactly one**:

| # | Destination | What goes here | Test |
|---|---|---|---|
| 1 | **Skill** (`standards`/`project-standards`) | HOW: code/UI/db/test/security mechanisms + engineering philosophy | "It's how to build something" |
| 2 | **CLAUDE.md always-on** (stays) | (a) Behavior that applies to EVERY response (communication, language, permission guardrails, git topology) AND (b) **1-line policy anchors** for inviolable rules that must bind whenever code is written, per §13 | "Must apply even when no skill fires" |
| 3 | **CLAUDE.md facts/pointers** (stays) | Stack, commands, routes, proxy.ts; pointers to skills/docs/rules | "Project fact, not HOW" |
| 4 | **docs/ + GLOSSARY.md** | WHAT/WHY: domain, features, ADRs. **Plus (D3): runbooks/processes/operational checklists → `docs/operations-sop/`** (post-squash-hardening, vendor-placeholder release gate, worktree lifecycle, etc.) | "What/why or step-by-step procedure, not HOW-to-code" |
| 5 | **DROP** | Obvious/redundant/vague that a frontier LLM already knows. **Includes framework knowledge the LLM has** (e.g. generic useEffect discipline); extract any local gem first | rubric |
| 6 | **FLAG** | Contradiction / ambiguous / duplicate / contradicts current code | rubric |

Pre-resolved FLAGs (do not re-raise; see §13): git dev-policy (D17), PK naming (D18),
AI provider (D15), supabase default-target wording (D2).

Matt's "clean up CLAUDE.md" prompt remains fully subsumed (contradictions = FLAG;
redundant/obvious = DROP; essentials = #2; grouping = skills + splits).

## 6. File-level fate map

### CLAUDE.md files (5 touch points)
- `~/.claude/CLAUDE.md` → keeps bucket #2 (always-on behavior) + **the policy anchors and
  fundamentals anchor block per §13** + 1 pointer → `standards`. The HOW bodies migrate.
- `pareto/CLAUDE.md` (root) → keep facts (proxy.ts, routes, commands, monorepo) + pointers
  (`project-standards`, `docs/index.yml`, `.claude/rules/`). Remove ALL agent-os references.
- `apps/web/CLAUDE.md` → NEW, minimal: package purpose + web stack + pointer.
- `apps/mobile/CLAUDE.md` → NEW, minimal: package purpose + mobile stack + pointer.
- `AGENTS.md` (root) → symlink to `CLAUDE.md`. Do not touch.

### GLOSSARY.md
- Domain glossary = WHAT → stays as-is.
- Architecture-vocabulary section → its SOURCE migrates to `standards`; GLOSSARY.md keeps a
  pointer (repairs the broken `agent-os/standards/global/architecture-vocabulary.md` ref).

### Rules (27, excl `_archive-log.md`) — amended per D1/D2
- **SURVIVE as rules (deterministic edit-time guards; content ALSO copied into skills):**
  cross-platform-parity, data-api-grant-alignment, design-system-enforcement,
  email-integration-sync, entity-hook-ssot, log-sanitization, mandatory-page-metadata,
  migration-timestamp, monorepo-import-guard, no-cookies-in-cache-scope,
  post-migration-doc-sync, proxy-public-files, technical-inventory-sync, the operational part
  of supabase.md, dac.md behavioral triggers, **plus supabase-project.md** (project facts +
  always-on targeting safety; not skill material).
- **Absorbed → thin pointer → deletable after coverage map:** the rest (backend-layer-selection,
  documentation, edge-functions, expo-env-prefix, logging-enforcement, mobile-auth-pattern,
  platform-file-pair, security, stripe, supabase-health-check, workspace-scope-neutral, ...).
- **Fixes required during absorption (audit findings):** dead globs `src/**` in security.md /
  stripe.md / supabase.md → `apps/web/**`; dead refs to archived `~/.claude/rules/*` → redirect
  or strip; missing sibling `supabase-foundation-sync.md` ref in email-integration-sync;
  "default dev" vs "default local" unified to **local** (D2); documentation.md's "project values
  live in rules" clause stays valid because supabase-project.md survives.
- Coverage map remains mandatory before ANY rule deletion.

### agent-os
- `agent-os/` dir, the plugin, `~/.claude/agent-os/` reference, and `/inject-standards`,
  `/discover-standards`, `/index-standards`, `/plan-product`, `/shape-spec` all die.
- Known consequence: the specs/planning workflow (`agent-os/specs/<spec>/plan-status.yml`)
  goes with it. Replacement = separate future conversation, OUT OF SCOPE.

### Cross-references to agent-os (audit: 213 .md files + ~20 non-md) — per D4
- **Rewrite LIVE files only:** active docs (incl. `docs/index.yml`), code comments
  (`supabase/functions/_shared/*`, `packages/*`, `apps/web/*` incl. tests), scripts
  (`create-project.sh`, `verify-template-counters.sh`), CI (`.github/workflows/*`,
  dependabot), README.md, MEMORY.md, FORK-GUIDE.md, the 7 project SKILL.md files,
  GLOSSARY.md, both CLAUDE.md.
- **Leave stale (historical):** `docs/decisions/*` (immutable ADRs) and `docs/archive/*`.
  The deferred ADR-corpus audit lives in the roadmap (Meta section).
- Phase B must produce a pointer-rewrite map (file → old ref → new target) before deletion.

## 7. Phase A — analysis ONLY (read-only, no writes, no deletes)

1. **Backups first:** copy `~/.claude/CLAUDE.md`, `pareto/CLAUDE.md`, `pareto/agent-os/`,
   `pareto/.claude/rules/` to a dated backup folder.
2. **Sources to absorb:** 209 agent-os standards + 27 rules + 2 CLAUDE.md + arch-vocabulary.
3. **Agent slicing (re-sliced by audit; each < 100k tokens):** `database` (128KB),
   `supabase` (232KB), `frontend` split in 2 (552KB total), `global` split in 2 (532KB total),
   `integrations` + `react-query` together (100KB), one for `rules/`, one for
   `CLAUDE.md`/`GLOSSARY.md`. **= 9-10 agents**, parallel, independent.
4. **Per-file rubric:** each instruction → one of the 6 destinations (§5); within #1 apply the
   principle/mechanism split (§4) AND the policy/mechanism split (§13). KEEP entries rewritten
   to code-as-context (good/bad example + one line of why).
   **Rubric calibration (audit gap #8): every Phase A agent prompt includes 3 gold examples:**
   - `supabase/response-envelope.md` → clean project-skill mechanism (the bar for #1-project).
   - `integrations/fintech-best-practices.md` → clean user-skill principle (the bar for #1-user).
   - `frontend/useEffect-discipline.md` → ~85% DROP (frontier-LLM framework knowledge) + 1 local
     gem extracted (the bar for #5).
   **And 4 systemic-pattern rules:** (a) code-snapshot tables (DDL, token hex values, subject
   lists) → replace with a pointer to the source file, never copy values; (b) pre-monorepo paths
   (`src/lib/...`, root `app/`) → correct to current monorepo paths while migrating; (c) refs to
   archived `~/.claude/` mechanisms (reset 2026-06) → strip or FLAG, never carry forward;
   (d) runbooks/processes → destination #4 (`docs/operations-sop/`), not skills.
5. **CLAUDE.md/CONTEXT agent extra deliverable (D16): the fundamentals anchor block**
   (~6-8 lines for user CLAUDE.md), compiled EXHAUSTIVELY from `software-fundamentals.md`,
   `dev-principles.md`, `outhouse-principle.md`, `staff-grade-pareto.md` + both CLAUDE.md.
   Minimum coverage checklist: shared design before coding; ubiquitous language; deep modules +
   Clarity Triad; interface IS the test surface; small deliberate steps / feedback rate;
   AI verbosity is a defect; KISS > YAGNI > DRY (extract at 3+, flag at 2); composition over
   inheritance; guard clauses + fail-fast; measurable cost rule; decoupling (outhouse: seams
   only with 2 real adapters); staff-grade Pareto 4 pillars; 80/20 (TDD for critical logic,
   profile before optimizing); software entropy / CaC-debt (flag divergent code, don't copy).
   **Owner approves the final wording.**
6. **Output:** structured markdown reports for human approval. Each report row:
   `source path | instruction | destination (1-6) | level (user/project) | action (keep-sharpen/drop/flag/split) | curated draft | notes`. Plus a DROP log and a FLAG queue.
   Nothing written/deleted. The CLAUDE.md/CONTEXT agent MUST separate bucket #2 (always-on,
   stays) from #1 (migrate) explicitly, honoring the §13 per-policy decisions.

## 8. Phase B — execution (after reports approved)

- **Curate:** the Phase A rubric produced the drafts.
- **Assemble:** use `/write-a-skill` to structure approved drafts into `standards` +
  `project-standards` (frontmatter, `description` tuned for auto-invocation + budget-aware
  per §2, reference-file layout).
- Rewrite the absorbed (non-surviving) rules as pointers; write the 4 minimal CLAUDE.md;
  create 2 new sub-CLAUDE.md; execute the pointer-rewrite map (§6).
- Delete agent-os (dir + plugin + refs) ONLY after coverage map + pointer map verified.
- Planning questions for B (reference-file granularity, description wording, final CLAUDE.md
  text) are answered AFTER seeing Phase A reports.

## 9. Open / flagged

- Replacement for the agent-os specs/planning workflow (`/shape-spec`): deferred.
- The other ~12 ecosystem repos: deferred; the universal `standards` skill becomes reusable.
- FLAG queue from Phase A: resolved with user (D15/D17/D18 already pre-resolved).
- Skill description budget: check via `/doctor` (§0.3); mitigate with `skillOverrides`.
- ADR corpus audit + portable `/standards-migration` skill: in roadmap (Meta section).
- Residual risks accepted by owner (D6, D10): fintech and protect-pre-built-code have NO
  always-on anchor; they rely on skill auto-invocation + surviving guards.

## 10. HANDOFF — audit brief (EXECUTED 2026-06-11)

The 8-point audit below was executed on 2026-06-11 (fresh thread, read-only). Verdict:
**NO-GO as originally drafted; GO after patches**, all of which are now merged into this doc:

1. Load-bearing fact: ✅ verified verbatim (+2 bonus facts: skill `paths:`, description budget).
2. Coverage audit (18 sampled): ❌ 56% ambiguous → taxonomy amended (§5: policy anchors,
   runbooks→SOP; §7: gold examples + systemic-pattern rules).
3. Always-on leak test: ❌ leaks found → resolved per-policy in §13 (D5-D16).
4. Pointer integrity: ❌ 213 .md + ~20 non-md refs (draft assumed ~1) → D4 strategy in §6.
5. Rule-deletion safety: ❌ 15 edit-time guards + 1 misfit → D1/D2 survival list in §6.
6. Token budget: ❌ frontend (552KB) and global (532KB) each exceed 100k tokens → re-sliced §7.3.
7. Scope creep: ⚠️ user-CLAUDE.md trim would have changed the other 12 repos' safety net →
   closed by the policy anchors (D5 etc.).
8. Code-as-context bar: ❌ too vague for 10 parallel agents → gold examples + rules in §7.4.

## 11. Key facts & inventory

- agent-os standards: **209 files, 1.6MB**. Sizes: frontend 552KB (71 files), global 532KB (68),
  supabase 232KB (35), database 128KB (20), integrations 68KB (8), react-query 32KB (7).
- Project rules: **27** (26 with `paths:`; always-on: `dac.md`, `supabase-project.md`).
- User rules: 0. User CLAUDE.md: 102 lines.
- CLAUDE.md in repo: root only (+ `AGENTS.md` symlink). None in `apps/web`, `apps/mobile` yet.
- Existing skills: 28 user + 24 project + ~80 plugin. No name collision with the two new ones.
- Ecosystem (out of scope): agent-os also in ~12 other repos + `~/code/agent-os/` +
  `~/.claude/agent-os/`.

## 12. Sources

- Matt Pocock cohort-004: "What is an AGENTS.md file", "Progressive Disclosure", "Using Skills
  for Steering", "Is Code Cheap".
- Reference skill example: `~/code/cohort-004-project/.claude/skills/coding-standards`.
- Official: https://code.claude.com/docs/en/skills.md (precedence line 110; `paths:` frontmatter;
  description budget ~1% context window).
- Global CLAUDE.md source-of-truth hierarchy (sharpened per D11).

## 13. Decision log (owner interview, 2026-06-11) — BINDING

| # | Topic | Decision |
|---|---|---|
| D1 | 15 edit-time guard rules | SURVIVE as `paths:` rules. Content also copied into skills; the rules keep deterministic activation. NOT deleted. |
| D2 | `supabase-project.md` | Stays a project rule (project facts + always-on targeting safety). Default-target wording unified to **"local"**. |
| D3 | Runbooks/processes | Route to `docs/operations-sop/` (post-squash-hardening, vendor-placeholder release gate, worktree lifecycle, design-first process shell). |
| D4 | agent-os cross-refs | Rewrite LIVE files only; ADRs/archive keep stale historical refs. ADR corpus audit deferred to roadmap (grill-me first). |
| D5 | Security-first | 1-line anchors STAY in user CLAUDE.md; HOW migrates to skills. |
| D6 | Fintech | ALL to skill (owner decision; accepted residual risk: no always-on anchor). |
| D7 | Realtime by default | Policy line + authorization-comment format STAY; mechanism to project skill. |
| D8 | Quality bar (staff-grade Pareto) | Line stays; detail to user skill. |
| D9 | Query performance (`uuid::text ILIKE` etc.) | All to skill. |
| D10 | Protect pre-built code | ALL to skill (owner decision; accepted residual risk). |
| D11 | Source-of-truth hierarchy | Line stays, sharpened: facts = code wins; prescriptions for new code = standards win; divergent existing code = CaC-debt (flag, don't copy). "Software entropy" body lives in the user skill. |
| D12 | Logging | Line stays (`logError()` mandatory in try/catch); rest to skill. |
| D13 | AI safeguards | Lines stay (never commit secrets; destructive migrations need explicit authorization; dep hygiene; pre-PR gates). Detail migrates. |
| D14 | Design system | All to skill; `design-system-enforcement` rule survives (D1) as the deterministic net. |
| D15 | AI provider | To skill. Resolution: Vercel AI SDK (library) + OpenRouter (default gateway) + latest Claude models default. |
| D16 | Engineering philosophy | Exhaustive anchor block (~6-8 lines) stays in user CLAUDE.md (checklist in §7.5; owner approves wording). Full body migrates to user skill. |
| D17 | Git contradiction | `dev` = fully open wins everywhere; correct any source claiming otherwise. |
| D18 | PK convention | PK column = `id`, type `uuid` (v4 today; v7 = future default swap, see roadmap). Document optional Stripe-style prefixed `public_id` (e.g. `user_8f3k2j`) for API/URL-exposed entities. `naming-data-model.md` corrected at migration. |
