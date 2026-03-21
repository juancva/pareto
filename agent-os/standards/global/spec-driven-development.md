# Spec-Driven Development

No spec = ask first. Spec defines the contract; tests verify it; code fulfills it.

## The Order

```
Spec → Tests → Implementation (always sequential, never parallel)
```

SDD and TDD are layers, not alternatives. Without a spec, tests can verify the wrong behavior correctly.

## Flow

```
Spec exists?
  |-- Yes --> Read it, clarify gaps, derive test cases, then implement
  |-- No  --> Is task 3+ steps, multi-layer, or touches financial/auth/state logic?
                |-- Yes --> Propose minimal spec, get approval, then TDD
                |-- No  --> Proceed directly (typo, single-line, simple CRUD getter)
```

## When a Spec is Mandatory

- 3+ implementation steps
- Touches multiple layers (DB + API + UI, or backend + integration)
- Financial or billing logic
- Auth, permissions, or security logic
- State machines or status transitions
- New domain or entity not yet in the codebase

## When a Spec is NOT Needed

- Typo fixes, comment updates, description improvements
- Single-line config changes
- Simple CRUD getters (single db.get + response, no conditions)
- Bug fixes with clear reproduction steps (the bug report IS the spec)

## Minimal Spec Template

```
Feature: [Name]
Input: What data does it receive? (types, required/optional)
Output: What does the caller get back? (shape, status codes)
Preconditions: What must be true before this runs?
Edge cases:
  - [null/empty input] --> [expected behavior]
  - [unauthorized access] --> [expected error]
  - [duplicate request] --> [idempotent response]
Acceptance: How do we know it works?
```

For larger features, use `/intake-spec` to generate a full `spec.md`.

## Example

```
// BAD -- jumping straight to code without defining the contract
// "Build a session booking endpoint" --> starts writing db.add immediately

// GOOD -- spec first, then derive tests, then implement
Feature: Book new therapy session
Input: provider_id (int), dependent_id (int), appointment_start (timestamp), session_format (text)
Output: { session object with id, status: "requested", bubble_id: null }
Preconditions:
  - Authenticated provider
  - Provider is active (not suspended/inactive)
  - No overlapping session for same provider at same time
Edge cases:
  - Provider suspended --> accessdenied error
  - Overlapping session --> badrequest with "Time slot unavailable"
  - Past appointment_start --> inputerror with "Cannot book in the past"
Acceptance: POST returns 200 with session object, status is "requested"
```

## SDD Feeds TDD

Spec contracts map directly to test cases:

```
Spec edge case: "Provider suspended --> accessdenied"
  --> Test: input = {provider with status "suspended"}, expect.to_throw

Spec edge case: "Overlapping session --> badrequest"
  --> Test: mock db.query to return existing session, expect.to_throw

Spec acceptance: "Returns session with status requested"
  --> Test: happy path, expect.to_equal($response.status) { value = "requested" }
```

Without the spec, you'd write tests based on assumptions -- and those assumptions might be wrong.

## Builder and Agent Rules

- **Read the spec BEFORE writing any code** -- not after, not during
- **Don't deviate from spec contracts without flagging** -- if you think the spec is wrong, flag it to the user first. Never "improve" silently
- **Spec is WHAT, not HOW** -- implementation details belong in code, not in the spec
- **When spec and code contradict** -- the spec wins until explicitly changed. Flag the contradiction

## Why This Matters for AI-Assisted Development

- Specs reduce errors in LLM-generated code by ~50% (arXiv, Feb 2026) -- bounded tasks aligned with context windows produce better results
- Without specs, AI amplifies hallucinations (DORA 2025) -- AI is an amplifier, not a corrector
- Specs don't guarantee compliance (Fowler) -- agents can ignore or misinterpret specs. Tests are the enforcement mechanism
- SDD without tests is documentation; SDD + TDD is a verifiable contract

## Rules

- **Spec before code** -- no 3+ step task without at least a minimal spec
- **Sequential layers** -- Spec --> Tests --> Implementation, always in this order
- **Tests derive from spec** -- every spec edge case becomes at least one test case
- **Spec is WHAT, not HOW** -- contracts, not implementation details
- **Don't deviate silently** -- flag spec contradictions before changing code
- **Bug reports are specs** -- clear reproduction steps count as a minimal spec
- **Planning pipeline produces specs** -- `/intake-spec` and `/shape-spec` formalize this
- See also: `testing-strategy` -- TDD rules and test pyramid
- See also: `code-quality` -- KISS > YAGNI > DRY, guard clauses
