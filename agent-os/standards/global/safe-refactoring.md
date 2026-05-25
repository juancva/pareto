# Safe Refactoring

Working code > perfect code. Improve incrementally, never rewrite everything at once.

## Entering unfamiliar code (step zero, before you refactor)

When taking over or extending code you do not yet understand (inherited project, unfamiliar module, fork you just cloned), the default failure is cleanup-first: renaming and reformatting before knowing what is load-bearing. Instead:

1. **Map before touch.** Trace ONE feature end to end (UI → RPC/Edge Function → DB → background jobs) before changing anything. Do not rename or reformat while mapping.
2. **High-risk scan by consequence** (not by ugliness): tables without RLS or with policies missing `WITH CHECK` or NULL leaks (`supabase/rls-pragmatic`), money/status writes with multiple writers, webhook handlers without signature verification, RPCs callable by `anon`, jobs without idempotency (`database/idempotency-and-dedup`). Order: exposure > money > irreversible > duplicates > silent failures > cost.
3. **Smallest safe intervention.** Stabilise the confirmed risk; propose larger refactors separately with their own justification (the priority matrix below). Comment WHY a guard exists, not WHAT the code does.

Then proceed with the priority matrix.

## Priority matrix

| Priority | Fix first | Why |
|----------|-----------|-----|
| 1. Security holes | SQL injection, XSS, missing auth | Can get hacked NOW |
| 2. Data corruption | Missing validation, wrong cascades | Loses data permanently |
| 3. Production bugs | Crashes, wrong calculations | Users affected NOW |
| 4. Performance | N+1 queries, missing indexes | Gets worse as data grows |
| 5. Code quality | Naming, structure, DRY | Makes future work harder |

Never skip to priority 5 when priorities 1-4 exist.

## Strangler fig pattern (gradual replacement)

```ts
// BAD: Big Bang rewrite
// Delete old code → Write new code → Hope it works

// GOOD: Write new alongside old → switch → remove old
// Step 1: Create new implementation
// OLD: src/hooks/useProducts.ts (messy but working)
// NEW: src/features/products/hooks/useProducts.ts (clean)

// Step 2: Switch import in the page
import { useProducts } from '@/features/products/hooks/useProducts';

// Step 3: Test thoroughly, then delete old file
```

## What to refactor vs leave alone

| Refactor NOW | Leave alone |
|-------------|-------------|
| Security vulnerabilities | Ugly but working CSS |
| Missing error handling on payments | Component naming you don't like |
| N+1 queries causing timeouts | Files organized differently than you'd prefer |
| Duplicated business logic (3+ copies) | Slightly verbose but readable code |
| Hardcoded secrets in code | Console.logs in development |

## Boy Scout Rule

Leave the code a little better than you found it — but only the code you're already touching.

- Fixing a bug in `useProducts`? OK to rename a confusing variable in that file
- Adding a feature to `CheckoutPage`? OK to extract a helper that simplifies the file
- Reviewing `LoginForm`? NOT OK to refactor the entire auth system

## Anti-patterns

- **Big Bang rewrite** — "Let me rewrite the entire auth system this weekend"
- **Premature refactoring** — cleaning code that will change again next week
- **Drive-by refactoring** — changing files unrelated to your current task
- **Refactoring without tests** — can't verify behavior is preserved
- **Multiple refactors in one PR** — impossible to review, impossible to revert

## Rules

- **Security first** — fix vulnerabilities before code quality
- **One concern per PR** — don't mix feature work with refactoring
- **Tests before refactoring** — if no tests exist, write them for current behavior FIRST
- **Human review for critical paths** — auth, payments, data mutations need approval
- **Commit often** — each commit should be a safe, revertable step
- **Don't chase perfection** — 80% clean + working > 100% clean + broken
- **One file/concern per commit** when AI is refactoring
- See also: `code-quality` for KISS > YAGNI > DRY
- See also: `migration-safety` for database refactoring
