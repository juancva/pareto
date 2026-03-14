---
ID: ADR-0008
TITLE: Re-scope Phase 1 — Apply Pareto Filter
AI_CONTEXT: Load when evaluating Phase 1 scope or understanding why SMS, User Location, Impersonation, and Image Optimization were moved out of Phase 1.
DEPENDENCIES:
  - ./0004-phase-one-scope-user-location-sms-impersonation.md
TECH: [domain]
---

# 0008. Re-scope Phase 1 — Apply Pareto Filter

**Date:** 2026-03-14
**Status:** accepted
**Supersedes:** [ADR-0004](0004-phase-one-scope-user-location-sms-impersonation.md)

## Context and Problem Statement

Phase 1 had 14 features, 4 of which had <60% cross-app-type coverage. ADR-0004 justified SMS, User Location, and Impersonation in Phase 1 based on specific target app types. After re-evaluating with the Pareto principle (20-30% effort → 70-80% value), these features don't meet the bar for a universal boilerplate core.

Additionally, OAuth (Google) was in Phase 2 despite ~75% coverage — higher than several Phase 1 features.

## Decision

**Move out of Phase 1:**
- **SMS (Twilio)** → Phase 3 / optional add-on (25% coverage)
- **User Location (Google Maps)** → Phase 3 / optional add-on (30% coverage)
- **Impersonation** → Phase 2 (40% coverage, not blocking)
- **Image Optimization** → Phase 2 (60% coverage, not blocking file uploads)

**Move into Phase 1:**
- **OAuth (Google)** — from Phase 2 (75% coverage, users expect social login)

**Phase 1 goes from 14 → 11 features**, all with ≥60% coverage or architecturally foundational.

**Optional features strategy:** SMS and User Location become documented installation guides in `docs/features/` rather than pre-built core. Projects that need them follow the guide to add them.

## Consequences

- Phase 1 is more focused and faster to deliver
- SMS-dependent 2FA must wait for Phase 2/3 (email-based 2FA covers most cases)
- Projects needing maps/SMS add them via documented guides, not fork cleanup
- ADR-0004's reasoning (specific target apps) remains valid for those apps — they follow the installation guide
