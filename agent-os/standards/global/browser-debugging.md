# Browser Debugging & Testing Tools

Three complementary browser tools + testing stack. Select by purpose.

## Testing & Verification Pyramid

```
                      /  Human QA  \               Step 8: claude --chrome + user
                     /--------------\
                    /  E2E (3-5 flows) \           Step 5: agent-browser (primary) > Playwright (CI)
                   /--------------------\
                  / Visual verification   \        claude --chrome screenshots/GIFs
                 /------------------------\
                /   Integration tests       \      Step 5: Vitest + test DB
               /----------------------------\
              /       Unit tests (always)      \   Step 3: Vitest (gate — must pass)
             /----------------------------------\
```

Vitest always runs first (gate). Browser tools layer on top — never replace automated tests.

## Three Browser Tools

| Tool | Purpose | Protocol | Your Chrome session | Headed |
|------|---------|----------|-------------------|--------|
| **`claude --chrome`** (native) | QA/testing: navigate, click, fill forms, screenshots, GIFs, console | Native Messaging | YES — real profile | YES |
| **`agent-browser`** (Vercel, v0.22.2) | Autonomous headless E2E, 93% fewer tokens, visual regression, batch, auth vault | CDP (Chromium) | NO — headless instance | NO (default) |
| **Chrome DevTools MCP** | Deep debugging: source-mapped traces, perf profiling, network, a11y. Combo: `agent-browser get cdp-url` connects to same browser | CDP | NO — debug instance | NO |

All work from Cursor terminal. They complement each other — never compete.

## Tool Selection

### Testing & QA (Step 5 + Step 8)

| Tool | When | Why |
|------|------|-----|
| Vitest | Always (step 3 + 5) | Unit + integration, fast, CI-ready |
| **`agent-browser`** | Autonomous headless E2E (3-5 flows) | 93% fewer tokens, snapshot+refs workflow, CI-ready |
| Playwright | E2E cross-browser (when Safari/Firefox matters) | Cross-browser, mature, Page Object Model |
| TestSprite | Post-feature regression | Autonomous QA at scale (optional) |
| **`claude --chrome`** | Quick visual QA, form testing, human-assisted | Real session, GIF recording, human intervention |

### Debugging (Step 6)

| Need | Tool |
|------|------|
| Console errors + custom debug logs | `claude --chrome` OR Chrome DevTools MCP |
| Reproduce user actions in real session | `claude --chrome` |
| Autonomous headless reproduction | `agent-browser` (snapshot → click → fill → screenshot) |
| Network inspection (detailed payloads) | Chrome DevTools MCP |
| HAR capture for offline analysis | `agent-browser network har start/stop` |
| Source-mapped stack traces | Chrome DevTools MCP |
| Performance profiling | Chrome DevTools MCP or `agent-browser profiler start/stop` |
| Accessibility audits | Chrome DevTools MCP |
| Production errors | PostHog/Sentry MCP → delegate to agent |

### Decision Shortcut

```
Test a flow as a real user?            → claude --chrome
Autonomous headless E2E?               → agent-browser
Debug internals (network, perf)?       → Chrome DevTools MCP
Automated E2E for CI (cross-browser)?  → Playwright
Production error triage?               → PostHog/Sentry (delegate)
```

## BAD: Parsing raw HTML for interaction

```bash
# DON'T — fragile, wastes tokens
curl https://example.com | grep -o 'id="submit"'
```

## GOOD: Snapshot + refs workflow (agent-browser)

```bash
agent-browser open http://localhost:3000/auth/login
agent-browser wait --load networkidle
agent-browser snapshot -i
# Output: @e1 [input] "Email", @e2 [input] "Password", @e3 [button] "Sign In"
agent-browser fill @e1 "user@example.com"
agent-browser fill @e2 "password123"
agent-browser click @e3
agent-browser wait --url "**/protected"
agent-browser screenshot /tmp/login-success.png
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

## agent-browser Auth for Protected Routes

### Auth vault (recommended, v0.22.2+)

```bash
# Save credentials securely (password never in command history)
echo "$PASSWORD" | agent-browser auth save myapp --url http://localhost:3000/auth/login --username user --password-stdin

# Login with saved credentials
agent-browser auth login myapp
```

### Session persistence (alternative)

```bash
# Option 1: state save/load
agent-browser open http://localhost:3000/auth/login
agent-browser snapshot -i && agent-browser fill @e1 "user@test.com" && agent-browser fill @e2 "password"
agent-browser click @e3 && agent-browser wait --url "**/protected"
agent-browser state save ./test-auth.json  # Add to .gitignore

# Future runs
agent-browser state load ./test-auth.json

# Option 2: --session-name (auto-persistence)
agent-browser --session-name myapp open http://localhost:3000/auth/login
# ... login flow ...
agent-browser close  # State auto-saved; next time auto-restored
```

Fallback for CAPTCHA/2FA/OAuth: use `claude --chrome`.

## agent-browser Viewport & Responsive Testing

```bash
# Desktop
agent-browser set viewport 1440 900 && agent-browser screenshot desktop.png
# Tablet
agent-browser set viewport 768 1024 && agent-browser screenshot tablet.png
# Mobile
agent-browser set viewport 375 812 && agent-browser screenshot mobile.png
# Device emulation (viewport + user agent)
agent-browser set device "iPhone 14" && agent-browser screenshot iphone.png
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

### Pattern 3: agent-browser reproduce → DevTools MCP inspect

1. `agent-browser open <url>` → `snapshot -i` → reproduce the bug via clicks/fills
2. `agent-browser get cdp-url` → connect Chrome DevTools MCP to the same session
3. Chrome DevTools MCP → `list_console_messages`, `list_network_requests`, `performance_start_trace`
4. Fix → `agent-browser screenshot` to verify

### Pattern 4: agent-browser responsive QA

1. For each viewport (1440, 768, 375): `agent-browser set viewport W H` -> `screenshot`
2. `agent-browser diff screenshot --baseline before.png` for visual regression
3. `agent-browser console` to check for viewport-specific errors

### Pattern 5: Visual Regression workflow

1. Capture baseline: `agent-browser screenshot /tmp/baselines/page-desktop.png`
2. Make the code change
3. Capture current: `agent-browser screenshot /tmp/current/page-desktop.png`
4. Compare: `agent-browser diff screenshot --baseline /tmp/baselines/page-desktop.png /tmp/current/page-desktop.png`
5. Report mismatch % (>5% = significant visual change, investigate)
6. For multi-viewport: repeat for each viewport (1440, 768, 375)

### Pattern 6: Batch execution for multi-viewport screenshots

For known sequences, use batch mode to avoid round-trip overhead:
```bash
echo '[["open","http://localhost:3000/page"],["wait","--load","networkidle"],["set","viewport","1440","900"],["screenshot","desktop.png"],["set","viewport","768","1024"],["screenshot","tablet.png"],["set","viewport","375","812"],["screenshot","mobile.png"]]' | agent-browser batch --json
```

### Advanced Wait Patterns

```bash
# Wait for specific text to appear (more reliable than networkidle for SPAs)
agent-browser wait --text "Success"

# Wait for a custom JS condition (dynamic content)
agent-browser wait --fn "() => document.querySelector('.loaded')"

# Wait for network idle (default after open, use after navigation)
agent-browser wait --load networkidle
```

## Rules

- `claude --chrome` = human-assisted QA (Step 5/8), `agent-browser` = autonomous headless E2E (Step 5), Chrome DevTools MCP = debugging (Step 6)
- `agent-browser` is primary for E2E — use Playwright only when cross-browser (Safari/Firefox) is required
- Always `wait --load networkidle` after `open` before `snapshot` (avoid pre-hydration snapshots)
- Always re-snapshot after navigation or DOM changes (refs invalidate)
- Delegate Chrome DevTools MCP complex calls to `debugger` agent (context protection)
- Delegate extended agent-browser flows to `test-writer` or `debugger` agent
- Always cleanup debug console.logs before commit
- Round-trip screenshots (before/after) for evidence-based fix verification
- `claude --chrome` gotcha: service worker goes idle → `/chrome` → reconnect
- `agent-browser` gotcha: first run downloads Chromium (~400MB); always `agent-browser close` when done
- Command reference: `~/.agents/skills/agent-browser/SKILL.md` (full docs with auth, sessions, iframes, eval, batch)
- See also: `ai-assisted-testing` for the 3-layer testing stack
- See also: `e2e-playwright-patterns` for Playwright E2E conventions
- See also: `testing-strategy` for the test pyramid
