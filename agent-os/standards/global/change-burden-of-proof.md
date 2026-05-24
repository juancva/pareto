---
name: Change Burden of Proof
description: A change without signal (real friction, fork failure, security finding, measured slowness) is churn. Default to no-op when in doubt. Doing nothing is a first-class output, not a fallback.
domain: global
tech: [global]
status: active
---

# Change Burden of Proof

Sister standard of `software-fundamentals.md` and `dev-principles.md`. Where those codify HOW to write code, this codifies WHEN a change is justified at all.

The default state of any proposed change is **no-op**. The burden of proof sits on the change, not on the absence of change. Aesthetic dissatisfaction, symmetry instinct, and "while we are here" impulses do not meet the bar.

## 1. What counts as signal (the only justifications)

A change is justified only when at least one of these is true:

| Signal | What it means | Example |
|--------|---------------|---------|
| **Real friction** | Someone (user, dev, fork operator) has hit the problem and lost time | "Fork bootstrap fails because env var X is missing from `.env.example`" |
| **Fork failure** | A downstream consumer reported a traceable anti-pattern | "Fork inherited `useEffect` race and shipped a regression" |
| **Security finding** | Audit, scanner, or human review flagged a real vulnerability | "RLS policy allows UPDATE without ownership check" |
| **Measured slowness** | Profiled performance gap with numbers | "TTFB > 1500ms on /portal/dashboard, p95" |
| **Concrete fork-safety landmine** | Pattern in the template that compounds when forks copy it | "RPC has 14.5h timeout for 50MB upload (T3-1)" |
| **Spec ambiguity** | Two engineers would reasonably interpret the same line differently | "Spec says 'admin can override' without scope" |
| **Documented decision** | An ADR or standard explicitly mandates the change | "ADR-0080 requires two-adapter parity sweep" |

## 2. What is NOT signal (anti-patterns)

These look like signal but are not:

- **Symmetry instinct.** "File X has a Y helper, file Z does not, let me add one." Symmetry across files is not a reason. Each file's needs are independent.
- **Aesthetic dissatisfaction.** "This feels duplicated." If the duplication does not cost measurable rework, it stays.
- **Consolation features.** Adding a side flag, a small wrapper, a "nice to have" toggle because the main change was rejected. Side-quests inherit the same burden of proof.
- **"While we are here" impulses.** Touching adjacent code "for cleanup" without signal multiplies blast radius.
- **Speculative future-proofing.** "We might need this when..." — that is YAGNI. See `dev-principles.md`.
- **Author preference.** "I would have written it differently." Working code that meets the standard stays as it is.

## 3. The reviewer test

Before flagging a change as needed, or before proposing one yourself, answer:

1. **What measurable thing breaks if we do nothing?** (If "nothing", reject the change.)
2. **What is the smallest change that resolves the signal?** (Not the cleanest, not the prettiest. The smallest.)
3. **Does the proposal introduce side-quests?** (If yes, split them; each side-quest gets its own burden of proof.)

If any answer is unclear, default to no-op and surface the signal as a question, not a change.

## 4. The author test (self-applied)

Apply this standard to your own proposals with the same rigor as to others':

- Consolation features have the same burden of proof as the main feature.
- Side flags need a real fork that would use them, not a hypothetical.
- Small wrappers need 3+ callers, not a "this will be useful" gut feel.
- Refactor PRs need a measurable cost being paid today, not an aesthetic preference.

The author test catches the cases where the standard would otherwise be applied selectively (others get critiqued, your own ideas escape).

## 5. Doing nothing is a first-class output

When a reviewer, builder, or skill ends a run with "no change recommended", that is not a failure. It is the correct outcome when no signal was found.

Skills must support a "no-op exit" cleanly:

- Audit skills report "no findings above the bar" without manufacturing findings.
- Polish skills can exit with "0 commits, terminal convergence" and be considered successful.
- Review skills can return "approved" without injecting nice-to-haves.

Manufactured findings train the user to ignore the radar entirely. Silence with confidence beats noise with severity.

## 6. Cross-references

- Sister: `software-fundamentals.md` (HOW to design + write)
- Sister: `dev-principles.md` (KISS > YAGNI > DRY axis + measurable-cost rule)
- Sister: `template-polish-discipline.md` (iter signal gate enforces this for polish runs)
- Sister: `ai-loop-safety-patterns.md` (loop exit conditions; same principle applied to iterative work)
- Cited by: ADR-0082 (audit-trail-deferred-template-default) — canonical project application of this standard
- Cited by: global CLAUDE.md (Communication Style section) — user's primary working principle
