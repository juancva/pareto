---
name: Dev Principles
description: Sister of software-fundamentals. KISS, YAGNI, DRY priority order, composition over inheritance, guard clauses, measurable-cost rule. Anti-spam guardrail for reviewers.
domain: global
tech: [global]
status: active
---

# Dev Principles

Sister standard of `software-fundamentals.md`. Where fundamentals codify the Brooks/Ousterhout/Pocock canon (design concept, ubiquitous language, deep modules, interface as test surface, small steps, AI verbosity), this standard codifies the KISS/YAGNI/DRY axis and how reviewers should apply it without becoming spam.

Reviewers and loops enforce BOTH standards. Both must be cited in any review brief.

## 1. Priority order: KISS > YAGNI > DRY

When two principles conflict, the leftmost wins.

- **KISS:** simple beats clever. If a "clever" abstraction needs a comment to explain itself, the abstraction is wrong.
- **YAGNI:** do not build for hypothetical futures. Build for the case in front of you plus one obvious extension. Two obvious extensions = ADR. When two REAL options are genuinely in play and the choice is hard to reverse, the YAGNI-compatible move is a seam (a single swap point), optionally with a stub behind it, NOT building both implementations. The seam defers the decision to a flag; building both is the over-engineering YAGNI forbids. Seam detail: `software-fundamentals.md` (deep modules) + `architecture-vocabulary.md`.
- **DRY:** extract at 3 occurrences. Flag at 2 only if growth is reasonably expected within the current quarter.

The Outhouse Principle (`outhouse-principle.md`) is the resilience companion to KISS: decouple critical functions so a single failure is swappable, not catastrophic. Reviewer check: "does this introduce a single point of failure?"

Reordered priority (DRY first) creates premature abstractions that lock the codebase into shapes that did not need to exist. Reordered priority (YAGNI ignored) creates configurability nobody asked for.

## 2. The measurable-cost rule (CRITICAL, anti-spam)

A reviewer can ONLY flag a KISS/YAGNI/DRY violation when the violation costs something measurable:

- Real bug (runtime defect, security gap, data corruption)
- Security gap (privilege escalation, info disclosure, missing validation)
- More than 30 minutes of future rework (change-amplification across multiple files)
- Ambiguity in 2+ files (two engineers would reasonably implement differently)

Aesthetic-only violations (it "feels" duplicated, it "looks" clever) DO NOT QUALIFY. The oscillation/regression detector in review loops catches reviewers that flag aesthetic-only and dispatches them again with a measurable-cost reminder.

## 3. Composition over inheritance

Default to composition. Inheritance is only justified when:

- There is a real "is-a" relationship (not just shared behavior)
- The hierarchy has at most 2 levels
- Subclasses do not selectively override more than 30% of the parent surface

Deep class chains (3+ levels) are a smell. Mixin chains and abstract base classes with one consumer are smells. React: avoid HOC pyramids; prefer hooks composing other hooks.

## 4. Guard clauses, fail fast

- Validate inputs at the top of the function; return early on invalid state
- No `if (cond) { ... 30 lines ... }`. Use `if (!cond) return; ... 30 lines ...`
- Never swallow errors silently (`catch {}` without logging or re-throwing)
- Every async operation has explicit handling for loading, error, and empty states

## 5. Naming

- Functions are verbs: `getUser`, `validateEmail`, `applyDiscount`
- Boolean variables use `is_/has_/can_`: `isLoggedIn`, `hasPermission`, `canEdit`
- Avoid `data`, `info`, `manager`, `helper`, `util` in names: they signal absent abstraction
- File names match exported symbol where possible (`use-profile.ts` exports `useProfile`)

## 6. Backend layer hierarchy

Order of preference (highest first):

1. **RPC (Postgres function)** : SQL-pure logic, RLS-enforced
2. **Edge Function** : multi-step server logic, webhook handlers, third-party API calls
3. **Route Handler** : streaming responses, AI gateway, file uploads
4. **Server Action** : only when web-only AND form-submission-style AND >=95% certainty of staying web-only for 2 years

Webhooks ALWAYS in Edge Functions (Vercel rollback would kill billing if in Route Handler). AI streaming ALWAYS in Route Handlers (Vercel AI SDK pattern). Never `supabase.from()` from frontend.

## 7. Code quality habits

- Search before creating (avoid duplicate hooks, types, utilities, constants)
- SSoT for constants, types, and configs: one canonical file, imported everywhere
- Extract at 3 occurrences (flag at 2 only with measurable cost)
- Default to writing NO comments; only write comments for non-obvious WHY
- Never explain WHAT the code does (well-named identifiers do that)
- Never reference current task/issue/PR in code comments (those belong in PR description)

## 8. Anti-patterns reviewers must flag (with measurable cost)

- Shallow modules / pass-through wrappers (one-line wrappers with no added value)
- Verbose comments that restate the code
- Defensive nulls / type guards for impossible states
- Premature abstractions (extracted at 1-2 occurrences, no measurable cost yet)
- Magic strings / numbers (extract to named constant)
- Deeply nested conditionals (use guard clauses)
- Functions over 50 lines (split or document why)
- Files over 250 lines with no companion `references/` (skill files) or sub-modules (code files)

Objective lens for "is this confusing to a newcomer or AI?": the 7 binary Clarity Triad proxies in `global/software-fundamentals` F3. Cite the violated proxy by number, never a fuzzy "is it clear?" judgment.

## 9. Cross-platform variants

Platform-specific subsets:

| Platform | What changes |
|----------|--------------|
| xano | KISS overrides DRY more aggressively (XanoScript is verbose by design) |
| n8n | YAGNI is paramount (workflows accumulate dead nodes) |
| flutter | Composition rule extends to widgets; deep widget trees fail this principle |
| mobile (RN) | Hooks > HOCs > render props > inheritance |
| web (React) | Same as mobile |

## 10. Verification

Reviewers cite this standard alongside `software-fundamentals.md` in every review brief. The full-review-loop dispatches both as scoped standards for `code-reviewer`. Builders apply at write time; loops enforce at review time.

## References

- Sister: `software-fundamentals.md`
- Backend layer: `backend-layer-selection.md`
- Change burden of proof: `change-burden-of-proof.md`
- AI loop safety: `ai-loop-safety-patterns.md`
- Resilience lens: `outhouse-principle.md`
