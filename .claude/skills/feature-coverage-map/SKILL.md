---
name: feature-coverage-map
description: "Use when regenerating the feature/test-coverage dashboard or checking if it is stale. Builds a gaps-first HTML catalog from the E2E matrix + app-snapshot. Triggers on /feature-coverage-map, coverage map. Also: featurecoveragemap, mapa-cobertura."
category: 3
model: sonnet
allowed-tools: Bash(python3:*) Read Grep Glob
---

# Feature Coverage Map

You are a Staff Data Engineer. Your job: turn this project's scattered coverage docs into one reliable, regenerable HTML dashboard, and never let it silently go stale.

## Category (Thariq)

Category 3 (Data Fetching & Analysis). Extracts data from project docs, transforms it into a consolidated model, renders a report artifact. The freshness check is a verification sub-feature.

## When to use

- Regenerating the dashboard after the test-coverage matrix or app-snapshot changed.
- Checking whether the existing dashboard is current ("is the coverage map stale?").
- Onboarding: someone wants one glanceable view of what flows exist and what lacks tests.

## When NOT to use

- Generating or editing the test-coverage matrix itself (that is `/test-audit` + the matrix doc; this skill only READS it).
- A project without `docs/architecture/technical-inventory/test-coverage-matrix.md` (no source to consolidate; run `/test-audit` first).
- A one-off custom visual of unrelated data (use `/explain` directly).

## What this produces

A self-contained HTML dashboard at `docs/product/feature-coverage-map.html`: a catalog of every user flow grouped by category, each with a test-status pill (tested / partial / not-tested) and a priority badge (P0/P1/P2), a gaps-first banner ordered by urgency, a stat row, a route map, and a health summary. Clicking a flow opens a detail drawer.

The dashboard is a SNAPSHOT. Its honesty depends on the freshness check: the HTML embeds the md5 of its source docs, so a later run can tell you it went stale.

## Why scripts, not redraw-by-LLM

Regenerating the HTML by asking the model to redraw it each time causes drift (colors, order, wording shift run-to-run). The whole point of this skill is a reliable, repeatable artifact. So:

- `scripts/extract-flows.py` deterministically parses the clean tables (flows + routes) and the source-hash manifest.
- `scripts/render-dashboard.py` holds the canonical, visually-verified template and fills it from a model JSON. Same model in, same HTML out.
- The LLM (you) only does the genuinely prose-y part: the per-flow descriptions, the gap notes, and the health summary (App Health has long free-form entries no parser handles cleanly).

## Sources (SSoT, do not invent)

| Source | What is read |
|--------|--------------|
| `docs/architecture/technical-inventory/test-coverage-matrix.md` | `### User Flows (E2E)` -> `#### Summary` table: flow, category, priority, status (the deterministic core) |
| `docs/product/app-snapshot.md` | `## Route Map` table; `### Known Bugs` + `### Tech Debt` for the health summary |
| `GLOSSARY.md` | Project framing for the intro line; hashed into the manifest |

If a source path differs in this fork, adjust the flags. Read `references/gotchas.md` before editing any script.

## Modes

| Invocation | Action |
|---|---|
| default / "regenerate" / "feature map" | Full regeneration (steps 1-5 below) |
| "is it stale" / "check freshness" / `--check` | Only run the freshness check (step 6), report, stop |

## Steps (regeneration)

Run from the project root.

### 1. Freshness pre-check (skip if the HTML does not exist yet)

```bash
python3 .claude/skills/feature-coverage-map/scripts/check-freshness.py \
  --html docs/product/feature-coverage-map.html
```

If it prints `FRESH`, tell the user the dashboard is already current and ask whether to regenerate anyway. If `STALE` (or the file is absent), proceed.

### 2. Extract the deterministic core

```bash
python3 .claude/skills/feature-coverage-map/scripts/extract-flows.py \
  --matrix docs/architecture/technical-inventory/test-coverage-matrix.md \
  --snapshot docs/product/app-snapshot.md \
  --context GLOSSARY.md \
  --out /tmp/fcm-model.json
```

This writes a partial model: `flows`, `cats`, `routes`, `stats`, `source_manifest`. If it errors with "no flows parsed", the matrix table header changed; read `references/gotchas.md` G1 and fix the parser, do not hand-author the flows.

### 3. Enrich the model (the part that needs your judgment)

Read `/tmp/fcm-model.json`. For EACH flow, add two fields, grounded in what the docs actually say (Gate 1: do not invent):

- `d`: a one-line product-language description of what the flow does (derive from the route map, the per-flow detail in the matrix, or the feature list). Keep it concrete.
- `why`: for a GAP flow (`partial`/`nottested`), one line on what is missing or why it matters. For a `tested` flow, omit `why` unless there is a notable fact (e.g., "spec E2E propia"). The most urgent P0 gap deserves an explicit "el mas urgente" framing.

Then add:

- `meta.title` (e.g., "Mapa de features y cobertura de test"), `meta.brand` (short topbar label), `meta.project`, and `meta.intro` (2-3 sentences: what the project is + what this view does). Language = the thread language (Spanish here), per html-artifact-spec section A.
- `health`: read `### Known Bugs` and `### Tech Debt` from app-snapshot (slice the sections, do not read the 115 KB file whole, gotcha G2). Summarize into 4-7 entries, each `{sev, label, text}` where `sev` is `sf` (should-fix), `fork` (fork-scoped compliance), or `nth` (nice-to-have). Plain text, no markup (the renderer escapes it).

Write the completed model back to `/tmp/fcm-model.json`.

### 4. Render

```bash
python3 .claude/skills/feature-coverage-map/scripts/render-dashboard.py \
  --model /tmp/fcm-model.json \
  --out docs/product/feature-coverage-map.html
```

### 5. Verify visually (Gate 3, mandatory for a layout artifact)

Per html-artifact-spec section L. Render with agent-browser and LOOK at the screenshots. Minimum: mobile (390x844) + desktop (1280x800); ideally add tablet (768x1024) and toggle dark.

```bash
agent-browser open "file://$(pwd)/docs/product/feature-coverage-map.html"
agent-browser set viewport 1280 800 ; agent-browser screenshot /tmp/fcm-desktop.png
agent-browser set viewport 390 844 ; agent-browser screenshot /tmp/fcm-mobile.png
```

Read the PNGs. Check: no horizontal scroll on mobile, grids reflow, sidebar collapses, status pills colored correctly, drawer opens on click, dark mode keeps contrast. Report "Gate 3: N viewports + light/dark OK" or list what you fixed. Browser engine: agent-browser default per the `browser-engine-policy` skill (`~/.agents/skills/browser-engine-policy/SKILL.md`; the repo rule file moved to `_archived/.claude/rules/`).

### 6. Open and report

```bash
open docs/product/feature-coverage-map.html
```

Report: coverage % , the gap count, the most urgent P0 gap, and the generation timestamp. Lead with the gaps (the actionable part), not the mechanism.

## Freshness check (standalone mode)

When the user asks "is the coverage map current?" run ONLY step 1 and report. Exit codes: 0 fresh; 1 stale (a source changed OR was deleted, listed); 2 error (HTML missing or no embedded manifest). The check resolves source paths against the HTML's git root, so it works from any directory. This is the answer to the stale-photo trap: the HTML knows which doc hashes it was built from.

## Context window safety

- Never read `app-snapshot.md` whole (115 KB). The scripts slice the needed sections; for the health summary, `grep`/`sed` the `### Tech Debt` block only.
- The model JSON is small; pass it via `/tmp`, not inline.
- agent-browser screenshots: Read the PNG, do not dump base64 into context.

## Gotchas

See `references/gotchas.md` (5 entries: header-keyed parsing, 115 KB slicing, hashing sources not HTML, HTML-escaping, status-enum normalization). Read it before editing any script.
