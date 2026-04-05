---
ID: ADR-0058
TITLE: Mobile Migration Scheduled Before Band B Feature Expansion
AI_CONTEXT: Load when planning the order of mobile/RN work vs. feature expansion phases, or when deciding whether to add mobile support before or after building new features.
DEPENDENCIES: []
---

# 0058. Mobile Migration Scheduled Before Band B Feature Expansion

**Date:** 2026-04-04
**Status:** accepted

## Context and Problem Statement

Blueprint Boilerplate is adding React Native (Expo SDK 53) support via a Turborepo monorepo migration. The plan has 14 pending phases of feature expansion (Band B: content management, auth extensions, chat, payments, AI, etc.). The question was whether to do the mobile migration first or build Band B features on the existing web-only codebase and retrofit mobile later.

## Considered Options

- **Mobile first (Phase 20, before Band B)** — migrate to Turborepo + Expo before building any Band B features, so all new features use shared packages from day 1.
- **Features first, mobile last** — complete all Band B features on the web codebase, then add mobile as a final phase (31+) and retrofit each feature for cross-platform compatibility.

## Decision Outcome

**Chosen:** Mobile first (Phase 20) — placing the Turborepo + Expo migration immediately after QA Gate (18) and UX Polish (19), before any Band B feature work.

### Consequences

- All Band B features (21-31) will be built with shared packages (packages/hooks, packages/db, packages/types) from the start, requiring no mobile retrofit work later.
- Developers forking Blueprint after Phase 20 get a monorepo with mobile support out of the box, even before Band B features are added.
- Phase 20 itself is a significant structural migration (moving Next.js to apps/web/, bootstrapping apps/mobile/, creating 6 shared packages) — it must complete cleanly before any feature work resumes.
- If Phase 20 is abandoned mid-way, Band B phases cannot safely start until the monorepo structure is stable.
