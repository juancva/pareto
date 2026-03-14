---
ID: ADR-0001
TITLE: Four-Table Logging System
AI_CONTEXT: Load when designing logging, error tracking, audit trails, or analytics event storage.
DEPENDENCIES: []
TECH: [domain]
---

# 0001. Four-Table Logging System

**Date:** 2026-03-06
**Status:** accepted

## Context and Problem Statement

The boilerplate needs a server-side logging strategy that covers four distinct concerns: runtime errors, data mutation history, product analytics, and external API activity. Using a single table or a single service for all four creates ambiguity about what belongs where and makes querying each concern harder.

## Considered Options

- **Four separate tables** — `system_logs` (errors/debug), `audit_logs` (who changed what), `analytics_events` (product metrics), `integration_logs` (webhooks/external APIs)
- **Single `logs` table** — one table with a `type` enum column differentiating all concerns
- **External service only (e.g., Sentry + PostHog)** — no DB-level logging at all

## Decision Outcome

**Chosen:** Four separate tables — clear separation of purpose, independent retention policies, and each table can be queried without filtering noise from the others.

### Consequences

- Cleaner queries: errors don't mix with audit trails, product metrics are isolated
- Independent retention: `system_logs` can purge old entries more aggressively than `audit_logs`
- Slightly more setup: four tables to scaffold instead of one
- PostHog serves as primary error tracking + `system_logs` as DB-level fallback when PostHog is unavailable
- Sentry added in Phase 2 as deep-debugging complement for production
