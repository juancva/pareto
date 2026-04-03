---
ID: ADR-0054
TITLE: Badge Color Strategy for Admin Tables
AI_CONTEXT: Load when creating or modifying Badge variants in admin data tables, or reviewing badge color usage in any table column.
DEPENDENCIES:
  - ../architecture/technical-inventory/utilities.md
TECH:
  - nextjs
---

# 0054. Badge Color Strategy for Admin Tables

**Date:** 2026-04-03
**Status:** accepted

## Context and Problem Statement

Admin data tables (audit logs, users) used multiple badge color variants (blue, amber, red, gray) across action, role, and status columns. Every action type had a distinct color, making the UI noisy and reducing the signal value of color. When everything is colored, nothing stands out.

## Considered Options

- **2-tier max (neutral + exception)** — most badge states use `secondary` (neutral gray); only destructive actions or deactivated status use `destructive` (red). Text carries the category, color carries the alarm.
- **Multi-tier (4+ variants)** — distinct colors per action type (created=blue, updated=amber, deleted=red, fallback=gray). More visual differentiation but creates color noise.
- **Monochrome (all neutral)** — every badge uses `secondary`. Maximum calm but loses the ability to highlight exceptions that need attention.

## Decision Outcome

**Chosen:** 2-tier max — 1 color per badge column, max 2 variants. Text carries category, color carries alarm. Default state = neutral (`secondary`), exception = colored (`destructive`).

### Consequences

- Cleaner visual hierarchy: the eye is drawn only to actual exceptions (deleted, deactivated)
- Simpler helper functions: `getActionVariant`, `getRoleBadgeVariant`, `getStatusBadgeVariant` each return only 2 possible variants
- Role column uses `default` (blue) for admin as a deliberate exception: privileged roles warrant visual highlighting
- New badge columns in future tables should follow the same principle before adding colors
