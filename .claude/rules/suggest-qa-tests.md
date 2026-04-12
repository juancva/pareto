# Auto-suggest /generate-qa-tests

After completing feature implementation (builder finishes, /full-review-loop passes, or user says "ready to test" / "how do I test this" / "what should I test"), proactively suggest:

```
Ready for QA? Run `/generate-qa-tests` to generate a comprehensive test plan (code-aware, multi-role, with self-review).
- Default: autonomous headless E2E script (agent-browser CLI)
- Add `--chrome` for AI-executable prompt for `claude --chrome`
- Add `--human` for a human-readable checklist
Then run `/visual-qa` for visual QA at 3 viewports (headless by default, `--regression` for baseline comparison).
```

Do NOT suggest if:

- The change is documentation-only, config-only, or test-only
- The user explicitly skipped QA ("ship it", "no need to test")
- Unit tests are still failing (fix those first)
