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
---
```

- `AI_CONTEXT` tells the AI when to load the file without reading it first
- `DEPENDENCIES` enables the AI to follow related context automatically

## Manifest-First Navigation

```yaml
# docs/index.yml — AI reads this FIRST
standards:
  - path: architecture/standards/docs-guidelines.md
    context: "DAC master standards. Load when creating or auditing documentation."
    priority: critical

technical-inventory:
  - path: architecture/technical-inventory/db-functions.md
    context: "DRY Guard. Check before creating any new database function."
    priority: high
```

- Every doc file must be listed in `index.yml`
- AI consults the manifest before scanning the filesystem
- Update `index.yml` whenever adding, moving, or deleting a doc file

## Rules

- **Semantic names only** — `kebab-case` folders and files, no numbered prefixes
- **Manifest controls priority** — `index.yml` with `critical > high > medium > low`
- **One concern per file** — split at topic boundaries, not at arbitrary line counts
- **Frontmatter required** — `ID`, `TITLE`, `AI_CONTEXT`, `DEPENDENCIES` on every atomic file
- **Update manifest on change** — add/move/delete a doc → update `index.yml` in the same PR
- See also: `naming-conventions` for code file naming, `code-comments-policy` for inline comments
