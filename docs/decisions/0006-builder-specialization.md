---
ID: ADR-0006
TITLE: Builder Specialization — supabase-specialist, nextjs-specialist, xano-specialist, ai-specialist, email-specialist
AI_CONTEXT: Load when deciding which agent to use for a task, or when evaluating whether to create a new specialized agent. Defines the routing matrix between builder and specialists.
DEPENDENCIES: []
TECH: [domain]
---

# 0006. Builder Specialization

**Date:** 2026-03-08
**Status:** accepted

## Context and Problem Statement

The `builder` agent handled all full-stack work (DB → RPC → hooks → UI), but tasks that were exclusively Supabase backend (RLS, Edge Functions) or exclusively Next.js (caching, RSC decisions) were sent to the builder with irrelevant context noise from the other layers. This produced less precise outputs and bypassed specialized domain knowledge (RLS INSERT/UPDATE parity, caching tiers, delivery DNS records, etc.).

## Considered Options

- **Keep builder as single agent** — simpler routing, but lower quality on domain-specific tasks
- **Specialize: create domain-specific agents** — more precise, pre-loaded domain expertise, context isolation; adds routing decisions overhead
- **NEXUS framework (61 agents)** — full specialization with formal orchestration pipeline; overkill for solo developer, high cognitive overhead

## Decision Outcome

**Chosen:** Selective specialization — create 5 new agents while keeping `builder` as the full-stack orchestrator for features that cross multiple layers.

5 new agents created:

| Agent | Scope | Domain |
|-------|-------|--------|
| `supabase-specialist` | user | RLS, Edge Functions, Realtime, Storage, Auth, pg_cron |
| `nextjs-specialist` | project | RSC, caching, Server Actions, Route Handlers, proxy.ts, SEO |
| `xano-specialist` | user | XanoScript step sequences, filter optimization, webhooks, business rules |
| `ai-specialist` | user | OpenRouter, Vercel AI SDK, embeddings, tool use, prompt engineering |
| `email-specialist` | user | React Email, Resend, SPF/DKIM/DMARC, bounce handling, CAN-SPAM/GDPR |

**Routing rule:** builder handles features that touch 2+ layers simultaneously. Specialists handle single-domain tasks. When in doubt, ask: "Does this task require changing more than one of: DB schema, backend logic, React hooks, UI components?"

### Consequences

- More precise outputs for domain-specific tasks (especially RLS security — now uses `model: opus`)
- Context window protection — specialist context doesn't pollute main thread with irrelevant layer info
- Additional routing decision required: user must know which agent to choose (mitigated by routing examples in each agent's description)
- `supabase-specialist` and `xano-specialist` have `memory: user` — accumulate institutional knowledge across projects over time
- NEXUS framework analyzed and rejected: existing planner → builder → /full-review covers equivalent value with 1/6 the complexity
