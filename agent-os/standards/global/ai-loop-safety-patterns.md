# AI Loop Safety Patterns

Five patterns that prevent rubber-stamping, scope creep, and premature exits in iterative AI quality loops. Apply these when building any skill that runs multiple audit/fix/review passes.

Extracted from research and implemented in `/iterate` and `/visual-qa-loop`.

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

## Reference implementations

| Skill                                      | Patterns used                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| `~/.claude/skills/iterate/SKILL.md`        | All 5 (Steps 0.4, 0.5, Adaptive Focus Rotation, Smart Re-reads, --verify) |
| `~/.claude/skills/visual-qa-loop/SKILL.md` | Patterns 1, 2, 3, 4 + CWS (FIX/FLAG/PASS verdicts instead of --verify)    |
