# Browser Debugging & Testing Tools

Two complementary browser tools + testing stack. Select by purpose.

## Testing & Verification Pyramid

```
                      /  Human QA  \               Step 8: claude --chrome + user
                     /--------------\
                    /  E2E (3-5 flows) \           Step 5: Playwright > Vercel agent-browser
                   /--------------------\
                  / Visual verification   \        claude --chrome screenshots/GIFs
                 /------------------------\
                /   Integration tests       \      Step 5: Vitest + test DB
               /----------------------------\
              /       Unit tests (always)      \   Step 3: Vitest (gate — must pass)
             /----------------------------------\
```

Vitest always runs first (gate). Browser tools layer on top — never replace automated tests.

## Two Browser Tools

| Tool | Purpose | Protocol | Your Chrome session |
|------|---------|----------|-------------------|
| **`claude --chrome`** (native) | QA/testing: navigate, click, fill forms, screenshots, GIFs, console | Native Messaging | YES — real profile |
| **Chrome DevTools MCP** | Deep debugging: source-mapped traces, perf profiling, network, a11y | CDP | NO — debug instance |

Both work from Cursor terminal. They complement each other.

## Tool Selection

### Testing & QA (Step 5 + Step 8)

| Tool | When | Why |
|------|------|-----|
| Vitest | Always (step 3 + 5) | Unit + integration, fast, CI-ready |
| Playwright | E2E critical flows (3-5) | Cross-browser, mature, Page Object Model |
| Vercel agent-browser | E2E when context matters | 93% fewer tokens |
| TestSprite | Post-feature regression | Autonomous QA at scale (optional) |
| **`claude --chrome`** | Quick visual QA, form testing | Real session, GIF recording, human intervention |

### Debugging (Step 6)

| Need | Tool |
|------|------|
| Console errors + custom debug logs | `claude --chrome` OR Chrome DevTools MCP |
| Reproduce user actions in real session | `claude --chrome` |
| Network inspection (detailed payloads) | Chrome DevTools MCP |
| Source-mapped stack traces | Chrome DevTools MCP |
| Performance profiling | Chrome DevTools MCP |
| Accessibility audits | Chrome DevTools MCP |
| Production errors | PostHog/Sentry MCP → delegate to agent |

### Decision Shortcut

```
Test a flow as a real user?        → claude --chrome
Debug internals (network, perf)?   → Chrome DevTools MCP
Automated E2E for CI?              → Playwright
Production error triage?           → PostHog/Sentry (delegate)
```

## BAD: Skipping verification

```
# DON'T — no visual proof
fix code → "should work" → commit
```

## GOOD: Evidence-based verification

```
# Round-trip with claude --chrome
claude --chrome → navigate → screenshot (before)
fix code
claude --chrome → navigate → screenshot (after)
# or GIF recording of the whole flow
```

## Combo Patterns

### Pattern 1: Console Logs + `claude --chrome`

1. Add `[DEBUG:entry/branch/exit]` console.logs at strategic points
2. `claude --chrome` → navigate → interact → Claude reads console output
3. Fix based on evidence
4. Screenshot or GIF to verify
5. **Cleanup**: remove ALL `[DEBUG:...]` logs before commit

### Pattern 2: Build → Test → Debug (single session)

1. Builder implements feature (Step 2)
2. `claude --chrome` → navigate → fill forms → verify visually (Step 5/8)
3. Bug found? → Chrome DevTools MCP for deep inspection (Step 6)
4. Fix → `claude --chrome` to re-verify

## Rules

- `claude --chrome` = QA/testing tool (Step 5/8), Chrome DevTools MCP = debugging tool (Step 6)
- Both are valid for reading console logs — use whichever is already active
- Delegate Chrome DevTools MCP complex calls to `debugger` agent (context protection)
- Always cleanup debug console.logs before commit
- Round-trip screenshots (before/after) for evidence-based fix verification
- `claude --chrome` gotcha: service worker goes idle → `/chrome` → reconnect
- See also: `ai-assisted-testing` for the 3-layer testing stack
- See also: `e2e-playwright-patterns` for Playwright E2E conventions
- See also: `testing-strategy` for the test pyramid
