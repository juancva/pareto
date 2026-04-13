# AI Loop Safety Patterns

Nine patterns that prevent rubber-stamping, scope creep, premature exits, and token waste in iterative AI quality loops. Patterns 1-5 prevent quality failures. Patterns 6-8 (ADR-0073) prevent token waste via progressive depth and cheap defaults. Pattern 9 optimizes model selection at dispatch time.

Extracted from research and implemented across `/iterate`, `/visual-qa-loop`, `/ui-ux-review-loop`, and `/full-review-loop`.

---

## Pattern 1: Scope Pin

**Problem:** Without a locked file/route list, the model expands what it considers in scope on each pass. By iteration 3, it is reviewing files unrelated to the original task.

**Rule:** At Phase 0, record the exact file or route list as `pinned_scope`. During the loop, only audit items in this list. If a finding references something outside the pin, FLAG it — do not chase it.

**Exception:** `--scope` argument can change the pin if the user explicitly provides it mid-loop.

**Example (from `/iterate`):**

```
### Step 0.4: Scope Pin
Record the exact file list discovered in Step 0.3 as `pinned_files[]`.
During the loop, ONLY audit files in this list.
If a finding references a file outside the pin: FLAG it (do not chase).
```

---

## Pattern 2: Goal Anchor

**Problem:** Without a stable goal statement, the model's focus drifts after several iterations. Iteration 3 may be reviewing a completely different concern than iteration 1.

**Rule:** At Phase 0, compose a 1-2 sentence goal anchor: `"{what was done} | {what the loop should verify} | {user's special attention}"`. Prepend this anchor to the carry-forward summary at every iteration boundary. Never summarize it away or modify it during the loop. If the model's focus drifts from this anchor, that is a bug.

**Example (from `/visual-qa-loop`):**

```
### Step 0.3: Goal Anchor
Compose: "{routes being tested} | visual quality + responsive correctness | {user's concern}"
Prepended to carry-forward at each iteration. NEVER modified during the loop.
```

---

## Pattern 3: Adaptive Focus Rotation

**Problem:** Running the same review dimensions at the same depth every pass produces diminishing returns. The model rubber-stamps clean dimensions instead of finding new issues.

**Rule:**

- Iteration 1: Role-specific dimension is PRIMARY (plays to the role's natural strength)
- Iteration 2+: the dimension with the most FLAGs from the previous iteration becomes PRIMARY
- Ties broken by: security > correctness > completeness
- All dimensions still run every pass; PRIMARY gets deep attention, others get surface scan

This is adaptive, not a rigid rotation table. The loop focuses where the problems actually are.

**Example (from `/iterate`):**

```
#### Adaptive Focus Rotation
- Iteration 1: Role-Specific is PRIMARY
- Iteration 2+: dimension with most FLAGs from previous iteration is PRIMARY
- Ties: security > correctness > completeness
```

---

## Pattern 4: Smart Re-reads

**Problem:** Re-reading all files every iteration pollutes context with unchanged content and wastes the context budget on files the loop has already processed.

**Rule:**

- Iteration 1: read ALL pinned files (establish baseline)
- Iteration 2+: re-read ONLY files that were (a) edited in previous iteration, (b) flagged but not yet resolved, or (c) required by the primary focus dimension
- **3-file threshold exception:** If pinned list has 3 or fewer files, always re-read all. Delta optimization is not worth the complexity for single-file audits.

**Example (from `/iterate`):**

```
##### Smart Re-reads
- Iteration 1: read ALL pinned files (baseline)
- Iteration 2+: re-read ONLY files edited or flagged in previous iteration
- If pinned_files has 3 or fewer files: always re-read all
```

---

## Pattern 5: Objective Exit Gate (`--verify`)

**Problem:** Loops that exit based only on model self-assessment ("all dimensions PASS") can exit prematurely. The model may believe it is clean when linter, tests, or CI would disagree.

**Rule:** Provide an optional `--verify "cmd"` flag. When set, the loop cannot exit `all_clean` unless the command returns exit 0. If the command fails, parse its output as new findings and continue the loop.

**Behavior:**

1. Run command after all dimensions reach PASS
2. Exit 0: proceed with `all_clean`
3. Non-zero: parse output, create new findings, continue loop
4. Report: `Verification: {cmd} -> {pass/fail}`

**Example usage:** `--verify "pnpm lint"`, `--verify "pnpm test:critical"`

---

## Bonus: Context Window Safety (carry-forward)

Not a new pattern but mandatory in all loop skills. Between iterations, discard all verbose output. The ONLY carry-forward is:

```
Goal: {goal_anchor}
Iteration {N} summary: {N} improved, {N} flagged. Routes/files clean: {N}/{total}. Open: {list}.
```

These 4 lines are the entire carry-forward. Re-read files fresh each iteration (per Pattern 4) instead of relying on prior read memory.

---

## Pattern 6: Progressive Depth (ADR-0073)

**Problem:** Starting every iteration at full depth (all viewports, all reviewers, full checklist) wastes tokens when most routes/sections are clean. The expensive pass produces diminishing returns on already-clean items.

**Rule:** Iteration 1 is a triage pass at minimum depth. Escalate only where findings exist.

- **Visual loops:** Desktop-only triage → add Mobile for clean routes → Tablet only in final pass. `--thorough` restores all viewports from iteration 1.
- **Review loops:** Wave 1 uses quick prompt (P0/P1 only). Wave 2+ uses full checklist only on sections with findings from wave 1.
- **Reviewer dispatch:** Iteration 2+ maps modified files to domains and dispatches only matching reviewers (not all). 4+ domains = full tier fallback.

**Flag:** `--thorough` / `--deep` / `--full` to override and use max depth from iteration 1.

---

## Pattern 7: Conditional Reviewer Triggers

**Problem:** Dispatching all conditional reviewers on every invocation wastes tokens. A performance-reviewer on a 5-line CSS change adds cost with zero value.

**Rule:** Conditional reviewers have thresholds:

- `performance-reviewer`: 50+ lines changed OR query/data-fetching patterns detected
- `design-reviewer`: 5+ lines in UI-rendering .tsx with JSX (not logic-only .ts)
- Domain-specific reviewers: only when modified files match their domain

**Anti-pattern:** "if any .tsx changed" as a reviewer trigger (too broad).

---

## Pattern 8: Cheap Default, Flag for Thorough

**Problem:** Skills designed for exhaustive review become the default path, consuming maximum tokens on every invocation including trivial checks.

**Rule:** Every loop skill must have a cheap default mode and an opt-in thorough mode:

| Cheap default | Thorough flag |
|---|---|
| `--max 3` iterations | `--max 5` or higher |
| `--lite` (fewer reviewers, skip post-loop sync) | Full tier |
| `--quick` deslop (diff-only) | Full file deslop |
| Progressive depth (Pattern 6) | `--thorough` (all depths from iter 1) |
| Cross-page analysis off | `--cross-page` |

**Anti-pattern:** No `--max` on a loop skill. No `--lite` on a review coordinator.

---

## Pattern 9: Model-Aware Dispatch

**Problem:** Dispatching all reviewers at their default model (often opus) for every iteration wastes tokens. Verification passes (iteration 2+) and Light tier checks need pattern matching, not deep reasoning.

**Rule:** Orchestrators choose model tier based on three factors:

1. **Check type:** Mechanical checks (naming, imports, formatting) use sonnet. Deep reasoning checks (security, architecture, edge cases) use opus.
2. **Iteration number:** Iteration 1 uses agent default model. Iteration 2+ (verification) uses sonnet for all reviewers. Exception: if verifying a Critical finding from security-reviewer or architecture-reviewer, keep opus.
3. **Review tier:** Light tier forces sonnet for all dispatched reviewers. Standard and Full use agent defaults in iteration 1.

**Implementation:** The Agent tool supports `model: "sonnet" | "opus" | "haiku"` at call site, overriding the agent definition. Each agent starts with clean context (no state carry-over between model tiers).

**Anti-pattern:** Two-pass escalation (Sonnet triage then Opus deep on same files). Each agent re-reads all files from scratch, so prompt cost doubles. Only viable if triage filters >70% of files, which is unpredictable.

**Anti-pattern:** Using haiku for any code review. Haiku lacks reasoning depth for even mechanical checks; it produces too many false positives because it cannot distinguish context (e.g., hardcoded color vs design token).

---

## Reference implementations

| Skill                                      | Patterns used                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| `~/.claude/skills/iterate/SKILL.md`        | 1-5 (scope pin, goal anchor, adaptive focus, smart re-reads, --verify) |
| `~/.claude/skills/visual-qa-loop/SKILL.md` | 1-4, 6 (progressive depth: Desktop triage → Mobile → Tablet final pass) |
| `~/.claude/skills/ui-ux-review-loop/SKILL.md` | 1-3, 6, 7, 8 (triage-first waves, --max, --cross-page opt-in) |
| `~/.claude/commands/full-review-loop.md`   | 6, 7, 8, 9 (domain-mapped dispatch, conditional triggers, --lite, model-aware) |
| `~/.claude/commands/full-review.md`        | 9 (mobile-reviewer conditional model override) |
