---
ID: ADR-0108
TITLE: TestSprite as discovery layer over own-runner execution
AI_CONTEXT: Load when working with TestSprite, the /testsprite skill, autonomous E2E test generation, or the test-coverage-matrix SSoT. Explains why TestSprite is a discovery tool, not a permanent test runner, and how its interactive bootstrap is driven autonomously.
DEPENDENCIES:
  - docs/decisions/0105-browser-engine-policy.md
  - docs/architecture/technical-inventory/test-coverage-matrix.md
TECH: [testsprite, nextjs, supabase]
---

# 0108. TestSprite as discovery layer over own-runner execution

**Date:** 2026-05-25
**Status:** accepted

## Context and Problem Statement

The template needs broad end-to-end (E2E) test coverage without a human hand-writing every test. TestSprite is an autonomous AI testing tool (MCP server) that reads a PRD plus the codebase, generates a test plan, runs the tests in its cloud against the local app, and reports results. The question is what ROLE TestSprite should play in the template's long-term testing strategy, and how to drive it without a human in the loop.

Two frictions surfaced during the first integration:

1. **`testsprite_bootstrap` is interactive by design.** It starts a local HTTP server on a random port, opens a "Testing Configuration" form at `localhost:PORT/init`, writes `testsprite_tests/tmp/config.json` with `status:"init"`, and BLOCKS the MCP call until a human submits the form. In an autonomous flow nobody submits, so the call hangs forever (verified on `@testsprite/testsprite-mcp@0.0.38` via the tool's own `mcp.log`: bootstrap logs "started" but never "completed").

2. **TestSprite spends credits per run and depends on its cloud.** Using it as the permanent test runner couples the template's CI to a paid third party and a cloud tunnel.

## Decision

**TestSprite is a DISCOVERY layer, not a permanent execution layer.** It generates test plans and runs a first pass to discover flows, edge cases, and gaps. The discovered flows are absorbed into the project's own SSoT (`docs/architecture/technical-inventory/test-coverage-matrix.md`), and the long-term execution layer is the project's own runners (agent-browser headless, Playwright, vitest), which cost nothing and run in CI.

The interactive bootstrap is driven autonomously by submitting the wizard form via `POST /api/commit` (multipart `{mode, scope, port, login_user, login_password}`) from a concurrent background process while the blocked MCP call waits. No browser, no human, no subagent. This is encoded in the user-scope `/testsprite` skill ("run" mode) and its `scripts/unblock-bootstrap.sh` helper.

The bridge is bidirectional and lives in the `/testsprite` skill:
- `prd`: project DAC docs into a composite PRD for TestSprite.
- `run`: drive the MCP chain end to end autonomously (bootstrap unblock + generate + execute).
- `absorb`: merge TestSprite results back into the coverage-matrix SSoT.

## Alternatives Considered

**Option B: TestSprite as the permanent test runner.** Rejected: every CI run would spend credits and depend on TestSprite's cloud + tunnel being up. A template that forces forkers into a paid testing dependency for basic CI is wrong. TestSprite earns its cost at discovery time (when it finds flows you did not think to test), not at every commit.

**Option C: Skip TestSprite, hand-write all E2E with agent-browser/Playwright.** Rejected: loses the discovery value. TestSprite's strength is generating a broad plan from the PRD+code that a human would not enumerate by hand. The first run discovered 27 flows and surfaced two real environment-dependent findings (see Consequences).

**Option D: Complete the bootstrap wizard manually each time.** Rejected: it stops every autonomous flow dead, waiting for a human click. It also blocked this very integration for two days. The `/api/commit` unblock makes the whole pipeline autonomous.

## Consequences

**Positive:**

- `/testsprite` skill (user-scope) + `scripts/unblock-bootstrap.sh` make the full pipeline autonomous. The skill encodes three hard-won gotchas: the bootstrap blocks on the wizard (unblock via `/api/commit`); the PRD must be copied into `testsprite_tests/tmp/prd_files/` or `generate_standardized_prd` fails with `400 No files uploaded`; the execute command does not exit (keeps a 1h tunnel) so wait for `test_results.json` to appear, not for process exit.
- The commit POST MUST include the `port` field, or the server rebuilds config without `localEndpoint` and `generate_code_and_execute` fails with `TypeError: Invalid URL`.
- SSoT for E2E flows is `test-coverage-matrix.md` (30 seeded flows). TestSprite results are absorbed there via `/testsprite absorb --target ... --section "User Flows (E2E)"`.
- First real run (2026-05-25, 8 core-auth flows): 6 passed, 1 failed, 1 blocked. The two non-passes are environment-dependent email-link flows, not code bugs (see ADR-0109).

**Negative / costs:**

- `generate_code_and_execute` spends real credits (Starter plan, 550 credits). Scope every run (`testIds`) and confirm with the user before spending. Dev-mode caps at 15 tests, production at 30.
- `testsprite_tests/` (including `tmp/config.json`, which holds the test login password) MUST stay gitignored.
- The `/testsprite` skill currently lives user-scope (`~/.claude`), so it does NOT travel with a fork. A future ecosystem-migration review decides whether to copy the skill + script into the repo so forkers inherit the capability. Until then, the repo ships the SOP and (planned) the helper script.

**Known limitation (resolved by ADR-0109):**

- Email-dependent flows (signup email confirmation, password recovery link) cannot be completed by any runner without a way to obtain the email link. ADR-0109 records the chosen mechanism (`auth.admin.generateLink` primary, Mailpit HTTP API secondary).
