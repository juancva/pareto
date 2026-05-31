---
TITLE: TestSprite Setup SOP
AI_CONTEXT: Load when setting up TestSprite for the first time on a fork, running autonomous E2E test generation, or debugging the bootstrap wizard flow.
DEPENDENCIES:
  - ../../docs/decisions/0108-testsprite-discovery-layer.md
  - ../../docs/decisions/0109-email-link-e2e-testing-strategy.md
  - ../../docs/architecture/technical-inventory/test-coverage-matrix.md
TECH:
  - testsprite
  - nextjs
  - supabase
---

# TestSprite Setup SOP

TestSprite is an autonomous testing service that explores your running app and generates E2E tests. In Pareto, it acts as a **discovery layer**: TestSprite generates tests and runs them once to validate they work; Playwright (or agent-browser) is the long-term execution layer. See ADR-0108.

Target: a forker gets TestSprite operational in under 10 minutes.

## Prerequisites

- A TestSprite account ([testsprite.com](https://testsprite.com))
- Your TestSprite API key (from the TestSprite dashboard)
- Dev server running on port 3000 (`pnpm dev:start`)
- Supabase local running (started by `pnpm dev:start`; check with `pnpm supabase:status`)
- Seed test account: `admin@example.com` / `Password123!` (created automatically by `pnpm supabase:reset`)

## API key setup

The API key goes in `.mcp.json` under the `TESTSPRITE_API_KEY` field. This file is gitignored: the key never touches git history.

```json
{
  "mcpServers": {
    "testsprite": {
      "env": {
        "TESTSPRITE_API_KEY": "your-key-here"
      }
    }
  }
}
```

**NEVER** commit `.mcp.json` with a real key. Verify `.gitignore` includes `.mcp.json` before pushing.

## Generated test files

TestSprite writes test files to `testsprite_tests/`. This directory is gitignored so generated tests do not ship with the template. Forks that want to keep specific generated tests should move them to `tests/e2e/` and commit them there.

## Running TestSprite

Three-step workflow:

```bash
# 1. Generate a test plan from the PRD / feature description
/testsprite prd

# 2. Execute the plan (launches the bootstrap wizard, then runs tests)
/testsprite run

# 3. Absorb passing tests into the coverage matrix
/testsprite absorb
```

All three steps are orchestrated by the `/testsprite` skill (user-scope, see note below).

## Bootstrap wizard gotcha

When `testsprite run` fires for the first time, TestSprite opens a browser wizard that **blocks** until it receives an unblock signal. The `/testsprite` skill and the companion script `~/.claude/skills/testsprite/scripts/unblock-bootstrap.sh` automate the unblock by posting to:

```
POST /api/commit?project_path=<encoded-path>
```

with a multipart body `{ mode, scope, login_user, login_password }`.

If you are running TestSprite outside the skill (e.g., from the CLI directly), you must send that POST manually. Use the test credentials: `admin@example.com` / `Password123!`.

## Email-link testing

Auth flows that require a real email link (signup confirmation, password reset) use **Mailpit**, bundled with `supabase start` at `http://127.0.0.1:54324`. No external service or disposable inbox is needed locally. See ADR-0109 for the full strategy and the Resend staging smoke option.

## Coverage SSoT

The test coverage matrix lives at:

```
docs/architecture/technical-inventory/test-coverage-matrix.md
```

After running `/testsprite absorb`, update the `### User Flows (E2E)` section of that file to reflect newly generated tests.

## Migration note: user-scope skill vs. fork scope

The `/testsprite` skill and `unblock-bootstrap.sh` script currently live **user-scope** (`~/.claude/`) and do **not** travel with a fork. Repo-side pieces that DO travel with a fork:

- This SOP
- `docs/decisions/0108-testsprite-discovery-layer.md`
- `docs/decisions/0109-email-link-e2e-testing-strategy.md`
- `docs/architecture/technical-inventory/test-coverage-matrix.md`
- The `.mcp.json` `testsprite` server entry (key excluded, gitignored)

A forker who does not have the skill installed must run the TestSprite CLI directly and handle the bootstrap wizard unblock manually (or install the skill from the author's `~/.claude/` ecosystem). A future decision is whether to migrate the skill and script into repo `.claude/` so they travel with forks automatically. Tradeoff: user-scope means the skill is shared across all of the author's projects but is invisible to forkers; repo-scope means it travels with the fork but duplicates the skill across every repo that forks Pareto.
