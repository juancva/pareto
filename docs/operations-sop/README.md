---
TITLE: Operations SOPs Index
AI_CONTEXT: Load this index first to select the relevant runbook. Each file is a self-contained step-by-step procedure for an operational task.
TECH: [global]
---

# Operations SOPs

Step-by-step operational procedures. One file per procedure. Load the specific file, not this index.

| File | Purpose |
|------|---------|
| `pre-launch-checklist.md` | Full checklist before every production deployment |
| `smoke-test-post-deploy.md` | 3-5 curl checks to validate a deploy succeeded |
| `pre-fork-security-checklist.md` | 10 mandatory items before a fork's first non-local deploy |
| `secret-rotation-log.md` | Rotation schedule, zero-downtime procedure, and append-only rotation log |
| `stress-testing.md` | k6 load test scenarios (baseline / stress / spike) and safety guards |
| `observability-workflow.md` | PostHog instrumentation checklist across BUILD, REVIEW, post-deploy VERIFY, MONITOR, and DEBUG phases |
| `template-polish.md` | Two-artifact polish procedure for forkable boilerplate iterations |
| `worktree-merge-lifecycle.md` | Create, merge, and clean up git worktrees for multi-phase feature waves |
| `post-squash-hardening.md` | Verify the three security primitives pg_dump drops on every squash-to-main |
| `design-first-process-shell.md` | The design-alignment gate to run before coding any non-trivial change |

## Existing runbooks (pre-ADR-0133)

| File | Purpose |
|------|---------|
| `auth-rate-limits.md` | Auth rate limit configuration and tuning |
| `deployment.md` | Vercel deployment steps and environment promotion |
| `email-resend-setup.md` | Resend domain verification and sending setup |
| `incident-response.md` | Incident triage and escalation process |
| `local-setup.md` | First-time local development environment setup |
| `machine-setup.md` | Developer machine setup and toolchain installation |
| `monitoring.md` | Monitoring and alerting configuration |
| `rich-text-editor-tiptap.md` | Tiptap editor integration and configuration |
| `testing-testsprite-setup.md` | TestSprite test runner setup |
