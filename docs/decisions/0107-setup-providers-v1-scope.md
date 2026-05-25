---
ID: ADR-0107
TITLE: /setup-providers v1 scope (Supabase remote + Vercel + Resend)
AI_CONTEXT: Load when extending /setup-providers, adding a new provider, or asked why Stripe / PostHog / Expo / GitHub are not part of post-fork setup automation.
DEPENDENCIES:
  - docs/decisions/0105-browser-engine-policy.md
TECH: [supabase, vercel, resend]
---

# 0107. /setup-providers v1 scope (Supabase remote + Vercel + Resend)

**Date:** 2026-05-24
**Status:** accepted

## Context and Problem Statement

The Pareto template needs a post-fork setup automation skill (`/setup-providers`) so a forker can run one command and have `pnpm dev:start` boot cleanly with real provider accounts wired in. The natural question is which providers v1 covers.

Candidates considered:

- **Supabase remote** (preview/staging project): the auth, DB, and storage backbone. Without it, the fork is a local-only demo.
- **Vercel**: the deploy target. Without it, no preview URL, no shareable build.
- **Resend**: transactional email. Without it, sign-up flows do not send confirmation emails locally; auth UX is broken end-to-end.
- **Stripe**: payments. Listed in roadmap, NO integration in code today (no `stripe` SDK, no webhook handler, no `subscriptions` table in v1).
- **PostHog**: observability. Opt-in per ADR-0022; default OFF on localhost; not needed for first boot.
- **Expo / EAS**: mobile deploy. Mobile is opt-in per ADR-0060; web fork does not need it.
- **GitHub**: repo creation. Forker already did `git clone`; nothing to automate.

## Considered Options

- **Option A (chosen): v1 covers 3 providers (Supabase remote + Vercel + Resend).** These are the minimum to make `pnpm dev:start` boot AND have sign-up email work end-to-end. Stripe, PostHog, Expo, GitHub are deferred to v2 (opt-in modules per provider, gated by user intent).
- **Option B: v1 covers 4 providers (add Stripe).** Rejected: there is no Stripe integration in code today. Setting up a Stripe account that has no webhook handler to receive events is theater. Adding Stripe to setup-providers BEFORE Stripe is wired in code creates an empty contract.
- **Option C: v1 covers 1 provider (Supabase only).** Rejected: the user pain is "pnpm dev:start boots but sign-up email fails silently." Solving only Supabase still leaves the email gap visible on first interaction.

## Decision Outcome

**Chosen: Option A.** v1 = Supabase remote + Vercel + Resend. Stripe deferred until the template has a Stripe integration in code. PostHog, Expo, GitHub deferred until 50%+ of forks ask for them or a fork reports concrete friction.

### Consequences

- `/setup-providers` orchestrator dispatches exactly 3 sub-skills: `/setup-supabase`, `/setup-vercel`, `/setup-resend`.
- The state file `.pareto/setup-state.json` declares 3 provider entries. Adding a fourth in the future is an additive change (no migration: missing keys default to `pending`).
- When Stripe is wired into the template (subscriptions table, webhook handler, RPC), a follow-up ADR will supersede this one to add a `/setup-stripe` sub-skill.
- Forkers who need PostHog, Expo, or GitHub repo creation will do those steps manually for v1. Documentation in `docs/fork-guide.md` lists them as "post-setup-providers" optional steps.

## Revisit triggers

This ADR should be reopened (superseded by a new ADR, not edited) when:

1. The template ships a Stripe integration in code (subscriptions table + webhook + RPC). Then `/setup-stripe` is the right add.
2. 50%+ of forks of this template request PostHog auto-setup. Then `/setup-posthog` becomes worth the surface area.
3. Mobile (Expo) becomes a default-on capability (no longer opt-in per ADR-0060). Then `/setup-expo` joins the v1 set.
4. A forker reports a concrete bug that automating GitHub repo creation would have prevented.

## Cross-references

- Browser engine policy: `docs/decisions/0105-browser-engine-policy.md`
- Roadmap: `docs/product/roadmap-ideas.md`
- Orchestrator skill: `.claude/skills/setup-providers/SKILL.md`
- Implementation plan: `~/.claude/plans/ya-enchanted-bird.md`
- Reused for email DNS: `.claude/skills/resend-setup/SKILL.md`
