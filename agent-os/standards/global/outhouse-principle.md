---
name: outhouse-principle
description: Resilience-via-decoupling lens. Separate critical functions so a single failure is swappable, not catastrophic. Complements KISS with a fault-isolation framing and a memorable analogy.
domain: global
tech: [universal]
status: active
---

# Outhouse Principle (resilience via decoupling)

Decouple critical functions so a single failure is swappable, not catastrophic. Simpler, separated systems are easier to manage and survive partial failure; complexity bias (integrating everything into one piece) creates single points of failure.

> **Enforced by:** Product-Minded Staff Engineer

This is a LENS, not a new mandate. It overlaps ~85% with KISS/YAGNI (`dev-principles.md`), deep modules + seams (`software-fundamentals.md`), `frontend/graceful-degradation.md`, and `global/backend-layer-selection.md` (webhooks rollback-safe = SPOF reasoning). Its distinct contribution is the unified fault-isolation framing plus the analogy.

## The analogy

- **Modern home (coupled):** the flush plumbing breaks and the whole toilet is useless. One failure, total loss.
- **Outhouse (decoupled):** the bucket fills and you swap the bucket; the structure keeps working. The critical function is isolated and replaceable.

## Principles

1. **Decoupling:** keep core functions separate; do not integrate everything into one massive piece.
2. **Minimize interdependence:** fewer connected pieces means fewer variables in a domino failure.
3. **Accessibility:** simple setups do not need highly skilled technicians to build or repair.

## When to use

- **Product/UI design:** core functions should not depend on too many background actions (a failing analytics call must not block checkout).
- **Architecture:** ask "does this change introduce a single point of failure?" before merging. Prefer a swappable seam over a hard-wired dependency.
- **Strategy:** strip excess layers so the primary goal stays reachable when one layer fails.

## Example

GOOD (decoupled): payment capture and the receipt email are separate steps. If email fails, the payment still succeeds and the email retries.

BAD (coupled): payment capture and receipt email in one transaction. The email provider being down rolls back the charge.

## Rules

- Treat "is this a single point of failure?" as a standard review question, complementary to the KISS check.
- When a critical function is hard-wired to a fragile dependency, isolate it behind a seam (the "swap the bucket" move).
- Do NOT over-apply: decoupling has a cost (more moving parts). Use it where a failure would be catastrophic, not everywhere. YAGNI still governs.

See also: `global/dev-principles.md` (KISS/YAGNI), `global/software-fundamentals.md` (deep modules, seams), `frontend/graceful-degradation.md`, `global/backend-layer-selection.md`.
