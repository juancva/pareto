# Documentation Structure

Semantic `kebab-case` names for all doc files and folders — no numbered prefixes.
A manifest file (`index.yml`) controls AI loading priority, not filesystem order.

## Naming

```
# BAD: numbered prefixes for ordering
docs/
├── 01-ARCHITECTURE/
│   ├── 01-standards/
│   │   └── 01-docs-guidelines.md
│   └── 05-technical-inventory/
│       └── 02-edge-functions.md
├── 02-CONTEXT/
│   └── 01-domain-rules/

# GOOD: semantic kebab-case, manifest controls priority
docs/
├── index.yml              # Master Map — controls loading order
├── architecture/
│   ├── standards/
│   │   └── docs-guidelines.md
│   └── technical-inventory/
│       └── edge-functions.md
├── context/
│   └── domain-rules/
```

- Numbered prefixes create brittle paths that break when inserting/reordering
- `index.yml` assigns priority (`critical`, `high`, `medium`, `low`) per file — no filesystem tricks needed
- Simpler paths are easier to reference, memorize, and grep

## One Concern per File

- Each doc file covers a single topic — split when a file addresses two unrelated concerns
- Max ~200 lines per atomic file — decompose further if exceeded
- Index files (`README.md` at folder level) link to atomic files but don't duplicate their content

## Frontmatter on Atomic Files

Every leaf-level doc file includes YAML frontmatter for AI navigation:

```yaml
---
ID: ARCH-DB-003              # Category prefix + domain + number
TITLE: Human-readable title
AI_CONTEXT: One-line instruction — when/why to read this file
DEPENDENCIES:                 # Relative paths to related docs
  - ../naming-rules.md
  - ../../context/domain-rules/marketplace-rules.md
TECH: [primary, secondary]   # Technology classification (multi-tech projects)
---
```

- `AI_CONTEXT` tells the AI when to load the file without reading it first
- `DEPENDENCIES` enables the AI to follow related context automatically
- `TECH` classifies the doc by technology stack (first value = primary owner). Use `domain` for tech-agnostic business logic. Must match the `tech:` field in `index.yml`

## Manifest-First Navigation

```yaml
# docs/index.yml — AI reads this FIRST
standards:
  - path: architecture/standards/docs-guidelines.md
    context: "DAC master standards. Load when creating or auditing documentation."
    priority: critical
    tech: [domain]

technical-inventory:
  - path: architecture/technical-inventory/db-functions.md
    context: "DRY Guard. Check before creating any new database function."
    priority: high
    tech: [supabase]
```

- Every doc file must be listed in `index.yml`
- AI consults the manifest before scanning the filesystem
- Update `index.yml` whenever adding, moving, or deleting a doc file
- Every entry must include `tech:` (technology classification array, first = primary owner)

## Lifecycle Documentation Layer

Every project must include three files that track PAST, PRESENT, and FUTURE state. These are non-negotiable — scaffold them with `/init-docs-architecture` or add manually when starting a project.

### Present — `docs/product/app-snapshot.md`

Single-file snapshot: "what does this app do right now?" Updated after every feature ships. The AI loads this first to orient itself without reading 20 files.

```markdown
---
ID: PROD-SNAPSHOT-001
TITLE: App Snapshot — Current State
AI_CONTEXT: Load FIRST when orienting to this project.
---
# App Snapshot
> Last updated: YYYY-MM-DD
## What This App Does
[2-3 sentences, current state only — not aspirational]
## Implemented Features
| Feature | Status | Docs |
...
## Known Limitations / Tech Debt
...
```

Update trigger: run `/ship-feature` after any feature ships.

### Past — `docs/decisions/` + `CHANGELOG.md`

**`docs/decisions/NNNN-kebab-title.md`** — Architecture Decision Records (MADR 4.0 minimal). Capture WHY a decision was made so the AI never re-debates settled choices. Files are immutable — supersede with new ADRs, never edit.

```markdown
---
ID: ADR-NNNN
TITLE: Decision Title
AI_CONTEXT: Load when [trigger]
ticket: [optional PM tool URL]
---
# NNNN. Title
**Date:** YYYY-MM-DD  **Status:** accepted
## Context and Problem Statement
## Considered Options
## Decision Outcome
### Consequences
```

**`CHANGELOG.md`** (project root) — Timeline of what changed. Format: `[YYYY-MM-DD-name]` sections (date-first for chronological sort, name for semantic context). Categories: Added, Changed, Deprecated, Removed, Fixed, Security.

```markdown
## [2026-03-07-auth-foundation]
### Added
- Email/password auth
```

Creation triggers: `/record-decision` for ADRs, `/ship-feature` for CHANGELOG entries.

### Future — `docs/product/roadmap-ideas.md`

Feature backlog with lifecycle `Status` column: `idea | backlog | committed | specced | building | shipped:partial | shipped | deprecated | removed`. Optional `Ticket` column accepts any PM tool URL (Linear, ClickUp, GitHub Issues, or blank for standalone).

```markdown
| Feature | Coverage | Status | Ticket | Details |
|---------|----------|--------|--------|---------|
| Auth | ~100% | `shipped:partial` | — | ... |
```

### Product strategy split

All product files live canonically in `docs/product/` — the DAC single source of truth. `agent-os/product/` exposes 3 planning-context files via symlinks so `/shape-spec` and `/plan-product` find them at their expected location.

```
docs/product/              ← CANONICAL LOCATION for all product files
  mission.md               — why the project exists        (symlinked from agent-os/product/)
  tech-stack.md            — tech stack + phase decisions  (symlinked from agent-os/product/)
  roadmap.md               — committed build plan by phase (symlinked from agent-os/product/)
  app-snapshot.md          — present state (what works TODAY)
  roadmap-ideas.md         — complete backlog with lifecycle tracking

agent-os/product/          ← SYMLINKS + README only
  mission.md    → ../../docs/product/mission.md
  tech-stack.md → ../../docs/product/tech-stack.md
  roadmap.md    → ../../docs/product/roadmap.md
  README.md     — explains the structure and why
```

**Setup when bootstrapping a new project:**
```bash
cd agent-os/product
ln -s ../../docs/product/mission.md mission.md
ln -s ../../docs/product/tech-stack.md tech-stack.md
ln -s ../../docs/product/roadmap.md roadmap.md
```

**Symlink rule:** Only the 3 stable planning files are symlinked — those that `/shape-spec` reads as product context. Instance-specific files (`app-snapshot.md`, `roadmap-ideas.md`) stay only in `docs/product/`, keeping planning context concise. Editing from either path (`docs/product/mission.md` or `agent-os/product/mission.md`) modifies the same file.

### PM Tool integration (optional)

- `ticket:` field in ADR frontmatter and `shape.md` — accepts any URL
- Lifecycle `Status` in `roadmap-ideas.md` works standalone (no PM tool needed)
- With a PM tool: PM tool is SSoT for task status; docs are SSoT for knowledge
- Ticket → links to spec/ADR in description; spec/ADR → `ticket:` field

### AI build loop

```
1. /shape-spec      → Plan + spec saved in agent-os/specs/
2. builder agent    → Implement (DB → RPC → hooks → UI)
3. /full-review     → Code + security + frontend + performance
4. test-writer      → Tests (TDD for critical logic)
5. debugger agent   → Fix issues
6. /ship-feature    → CHANGELOG + app-snapshot + roadmap status sync
7. /record-decision → If architectural decision was made
```

## Rules

- **Semantic names only** — `kebab-case` folders and files, no numbered prefixes
- **Manifest controls priority** — `index.yml` with `critical > high > medium > low`
- **One concern per file** — split at topic boundaries, not at arbitrary line counts
- **Frontmatter required** — `ID`, `TITLE`, `AI_CONTEXT`, `DEPENDENCIES`, `TECH` on every atomic file
- **Update manifest on change** — add/move/delete a doc → update `index.yml` in the same PR
- **Lifecycle files required** — every project must have `app-snapshot.md`, `docs/decisions/`, and `CHANGELOG.md`
- **`agent-os/product/` symlinks** — `mission.md`, `tech-stack.md`, `roadmap.md` in `agent-os/product/` are symlinks to `docs/product/`. Never store real content there — only symlinks and `README.md`
- **ADRs are immutable** — never edit; supersede with new ADR + update status to `superseded by NNNN`
- **CHANGELOG format** — `[YYYY-MM-DD-name]` sections; manual curation (not auto-generated from commits)
- See also: `naming-conventions` for code file naming, `code-comments-policy` for inline comments
