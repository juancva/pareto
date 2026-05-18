---
title: Fork-time filtering of docs/index.yml entries
status: accepted
date: 2026-05-17
tags: [template, fork, docs, scripting]
supersedes: []
superseded-by: []
---

# 0091: Fork-time filtering of docs/index.yml entries

## Context

`docs/index.yml` is the Master Map of Pareto's DAC (Documentation-as-Context) system: a 2000-line YAML index of every doc with a `path`, `context` (when to load), `priority`, `status`, and `tech` fields. AI agents read it first when entering the project to know what to load and in what order.

`.templateignore` tells `scripts/create-project.sh` which files to exclude from the rsync into a new fork. Today it excludes 13 Pareto-internal ADRs (`docs/decisions/0002-...`, `0004`, `0006`, ..., `0063`) and 6 QA baseline images (`docs/qa/baselines/...`).

Until iter-6 those two declarations lived independently. `docs/index.yml` continued to reference all 19 excluded files. Result: every fork received a Master Map with 19 broken pointers. The first time the fork's AI loaded the index, it followed pointers to files that did not exist on disk. Silent: no build error, just degraded context loading.

The same drift mechanism applies to any future `.templateignore` addition that touches a path indexed in `docs/index.yml`.

## Decision

Add a Python post-rsync step in `scripts/create-project.sh` (right after the `rsync` and before package.json renaming) that:

1. Reads `.templateignore` and collects all paths starting with `docs/`.
2. Reads the freshly-rsynced `docs/index.yml` line-by-line.
3. For each `- path: <p>` block, checks whether `<p>` matches any collected ignore pattern (exact match OR prefix-match on directories).
4. If matched, drops the block (the `- path:` line plus all subsequent indented lines until the next dash or de-indent).
5. Writes the filtered file back to the same location.

Implementation lives inline in `scripts/create-project.sh` (heredoc Python). No external dependency added; `python3` is required on macOS / Linux dev setups already.

Alternative considered: co-locate Pareto-internal ADRs under `docs/decisions/_internal/` and exclude the directory with one line. Rejected because moving 13 ADRs breaks every cross-reference (other docs, memory files, ADRs that cite each other), trading silent fork breakage for noisy Pareto-internal breakage.

Alternative considered: hand-curate `.templateignore` + Pareto-side `index.yml` cleanup as the fork ships. Rejected because every future polish iter would re-introduce the drift; rule cannot live in human memory.

## Consequences

- Forks now load a clean Master Map. Smoke test verified: 19 entries removed cleanly on fresh fork.
- Pareto's own `docs/index.yml` remains the SSoT of all references (including internal). The fork-time filter is the only place where the subset is computed.
- Future `.templateignore` additions that touch indexed paths are handled automatically; the maintainer does not need to remember to update both files.
- New dependency: `python3` in the fork shell. Already present on every supported dev OS.
- New ADR-coverage requirement (this ADR) for any change to the filter logic; failure modes (path normalization, YAML edge cases, deep nesting) should be considered before extending it.

## When to revisit

- If the index.yml file structure changes (e.g., switches from `- path:` blocks to a flatter schema), the filter logic needs to be updated to match.
- If `.templateignore` ever uses regex or globstar patterns, the simple `path == ignore or path.startswith(ignore + "/")` check needs to be extended.
- If a third "what exists in a fork" declaration appears (e.g., `.cursorignore`), unify the three at that point.
