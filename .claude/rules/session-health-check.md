# Session Health Check

At the START of every session (first substantive task), if the project has DAC (`docs/product/app-snapshot.md` exists):

1. Read `docs/product/app-snapshot.md` → look for the **App Health** section
2. If any item has severity `critical`:
   - Surface proactively: "Heads up: N critical items in app health: [list]. Consider addressing before new features."
3. If the current task touches an area with known bugs/debt:
   - Warn: "Note: [area] has known issue [BUG-XXX]: [description]"

When RESOLVING an item (fixing a bug, addressing debt):
1. Remove row from `docs/product/app-snapshot.md` App Health table
2. Add "Fixed" entry to `CHANGELOG.md` under `[Unreleased]` → `### Fixed` section
3. If the fix was the primary task, mention resolved ID in commit message
4. If the item has a Linear ticket ID in app-snapshot's "Linear" column:
   - Change ticket status to "Done" using `save_issue` (via sub-agent)
   - Add resolution comment using `save_comment` (see template in `~/.claude/rules/linear-issue-tracking.md`)

When DISCOVERING a new bug or debt item during development:
1. Add it to `docs/product/app-snapshot.md` App Health section immediately (don't wait for `/ship-feature`)
2. Use next sequential ID (`BUG-NNN` or `DEBT-NNN`)
3. If severity is critical or should-fix → defer Linear ticket creation to session-end or next review run (don't interrupt coding flow). The ticket will be created by `/full-review` Step 5e, `/full-review-loop` Post-Loop Step 3, or `/session-end`.
4. Or suggest: `/capture-knowledge "bug: description"` for the full validation flow
