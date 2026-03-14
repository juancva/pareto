---
ID: PROD-001
TITLE: Product Mission
AI_CONTEXT: Load when understanding what the product is, who it's for, and why it exists. Contains problem statement, target users, solution overview, and testing philosophy.
DEPENDENCIES: []
TECH: [domain]
---

# Product Mission

> **Ubicación canónica:** `docs/product/mission.md` — también accesible como `agent-os/product/mission.md` (symlink usado por `/shape-spec` y `/plan-product`).

## Problem

Every new web app requires re-implementing the same foundational features: auth, admin panels, payments, email templates, file uploads, error logging, multi-tenancy, and more. Existing Next.js + Supabase starters only cover basics (auth + landing page), leaving developers to rebuild 70-80% of common functionality from scratch on every project.

No equivalent to Bubble's built-in features or Airdev's Canvas framework exists in the Next.js + Supabase ecosystem.

**Core pain points:**
- Repetitive setup of auth, payments, admin, CRUD, and infrastructure on every new project
- Existing starters are too basic or outdated for real SaaS/marketplace/internal tool needs
- Without a solid foundation, each project accumulates inconsistent patterns and tech debt from day one
- Time wasted on solved problems instead of building each app's unique value

## Target Users

**Primary:** Personal use — accelerate own projects as a Next.js + Supabase developer.

**Future:** Potential distribution as open-source template or commercial product (similar to Airdev's Canvas framework for Bubble).

## Solution

A **Pareto boilerplate** — the 20-30% of functionality that applies to 70-80% of web applications, pre-built and ready from day one.

**Key differentiators:**

1. **Bubble-level completeness:** Not just auth — includes admin portal, Stripe, multi-tenant, email templates, chat, file uploads, image optimization, 4-table logging system (analytics_events, system_logs, audit_logs, integration_logs), impersonation, and more.

2. **Pareto-driven (80/20):** Every feature prioritized by cross-app-type coverage across 23 target app types. Features needed by most apps are built first. No bloat.

3. **Senior-quality code:** TypeScript strict, comprehensive testing strategy (unit + integration + regression + E2E with AI-assisted testing), DAC documentation, security-first (RLS, server-side validation, audit trails), and best practices enforced from day one. Forked projects inherit quality, not debt.

## Target App Types

23 app types (full cross-reference in `roadmap-ideas.md`):

SaaS, Marketplace, Internal Tool, Admin Dashboard, Client Portal, Community Platform, Booking/Scheduling, CRM/ERP, E-commerce, Fintech, Education/LMS, Healthcare/Wellness, Real Estate, Job Board/Recruitment, Event Management, Logistics/Delivery, Content/CMS, Newsletter/Media, Nonprofit/Donations, Property Management, Travel/Hospitality, Legal Tech, Food/Restaurant.

## Testing Philosophy

Testing is foundational, not an afterthought. Setup happens in Phase 1 so every feature is tested from the start.

**Testing tiers (aligned with `feature-development-workflow` standard):**

- **TDD:** Any business-critical flow — tests *before* implementation. Each app defines what's critical. Common examples by domain: financial calculations, auth/permissions, state transitions, webhooks, clinical scoring/screening logic (PHQ-9, GAD-7), SOAP note validation rules, exam grading/pass-fail thresholds, role-based access escalation (admin tools), approval workflows, eligibility checks, scheduling conflict detection. AI should detect TDD candidates (money, permissions, sensitive/clinical data, state machines, irreversible operations, scoring algorithms) and validate with the human before deciding.
- **80/20:** Non-critical CRUD/UI — implement first, then add tests covering happy path + most likely error path
- **Unit tests (Vitest):** Functions, hooks, utilities, business logic
- **Integration tests (Vitest):** Flows connecting multiple parts (API + DB, hooks + components)
- **Regression strategy:** Existing tests re-run after every change to detect breakage — automated in CI
- **E2E tests (Playwright):** 3-5 critical flows per feature, deterministic
- **AI-assisted E2E (Vercel Agent Browser / TestSprite):** Complex/exploratory flows tested with AI agents

> **Note:** "Regression testing" is a strategy, not a test type. Regression tests are unit/integration/E2E tests that already exist and are re-executed after changes to catch unintended breakage.
