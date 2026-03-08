# Inject Standards

Inject relevant standards into the current context, formatted appropriately for the situation.

## Usage Modes

This command supports two modes:

### Auto-Suggest Mode (no arguments)
```
/inject-standards
```
Analyzes context and suggests relevant standards.

### Explicit Mode (with arguments)
```
/inject-standards api                           # All standards in api/
/inject-standards api/response-format           # Single file
/inject-standards api/response-format api/auth  # Multiple files
/inject-standards root                          # All standards in the root folder
/inject-standards root/naming                   # Single file from root folder
```
Directly injects specified standards without suggestions.

**Note:** `root` is a reserved keyword — it refers to `.md` files directly in `agent-os/standards/` (not in a subfolder).

## Process

### Step 1: Detect Context Scenario

Before injecting standards, determine which scenario we're in. Read the current conversation and check if we're in plan mode.

**Three scenarios:**

1. **Conversation** — Regular chat, implementing code, answering questions
2. **Creating a Skill** — Building a `.claude/skills/` file
3. **Shaping/Planning** — In plan mode, building a spec, running `/shape-spec`

**Detection logic:**

- If currently in plan mode OR conversation clearly mentions "spec", "plan", "shape" → **Shaping/Planning**
- If conversation clearly mentions creating a skill, editing `.claude/skills/`, or building a reusable procedure → **Creating a Skill**
- Otherwise → **Ask to confirm** (do not assume)

**If neither skill nor plan is clearly detected**, use AskUserQuestion to confirm:

```
I'll inject the relevant standards. How should I format them?

1. **Conversation** — Read standards into our chat (for implementation work)
2. **Skill** — Output file references to include in a skill you're building
3. **Plan** — Output file references to include in a plan/spec

Which scenario? (1, 2, or 3)
```

Always ask when uncertain — don't assume conversation by default.

### Step 2: Read the Index (Auto-Suggest Mode)

Read `agent-os/standards/index.yml` to get the list of available standards and their descriptions.

If index.yml doesn't exist or is empty:
```
No standards index found. Run /discover-standards first to create standards,
or /index-standards if you have standards files without an index.
```

### Step 3: Analyze Work Context

Look at the current conversation to understand what the user is working on:
- What type of work? (API, database, UI, etc.)
- What technologies mentioned?
- What's the goal?

### Step 3.5: Domain Sweep Checklist

For EVERY domain in the index, ask yourself: "Does this task touch this domain?"

| Domain | Always check for... |
|--------|-------------------|
| database | Any DB query, migration, schema change, RPC |
| frontend | Any UI component, page, form, state management |
| global | ALWAYS — code-quality, naming, security, testing, documentation apply to everything. When building features or writing async code, also check observability-developer-workflow |
| integrations | Stripe, email, AI provider usage |
| react-query | Any data fetching, mutations, cache invalidation |
| supabase | Any Supabase client usage, RLS, edge functions, auth |

Mark each domain as "applies" or "skip with reason". This prevents tunnel vision on just the obvious domain.

### Step 4: Match and Suggest

Match index descriptions against the context. Use AskUserQuestion to present suggestions:

```
Based on your task, these standards may be relevant:

1. **api/response-format** — API response envelope structure, status codes
2. **api/error-handling** — Error codes, exception handling, error responses
3. **global/naming** — File naming, variable naming conventions

Inject these standards? (yes / just 1 and 3 / add: database/migrations / none)
```

Use tiered injection with mandatory domain sweep:

**Before suggesting, you MUST scan ALL domains** in the index and evaluate which standards apply. Do NOT stop after finding 2-3 matches — exhaustively check every domain.

- **Always-on (auto-inject, no asking):** These standards apply to virtually ALL coding tasks. Inject them silently every time:
  - `global/code-quality` — KISS > YAGNI > DRY, guard clauses, RORO
  - `global/naming-conventions` — file/DB/component/variable naming
  - `global/security-first` — auth + authorization + input validation
  - When **any code is written/modified, new features are added, or business rules change**, also always inject:
    - The relevant documentation structure standard (if it exists in the index)

- **Core (4-8):** Standards directly required by the task's domain. Always inject without asking. Examples: working on forms → `frontend/forms-zod-rhf` + `frontend/form-submission-patterns`; working on DB → `database/naming-data-model` + `database/migration-safety`; working on edge functions → `supabase/edge-function-design` + `supabase/edge-function-organization`; working on APIs/RPCs/error handling → `global/error-taxonomy` + `supabase/response-envelope`; building features or writing async/error-handling code → `global/observability-developer-workflow` + `global/feature-development-workflow`.

- **Relevant (3-10):** Standards that apply to the broader context (adjacent patterns, quality, testing). Present grouped and let the user confirm ("yes to all" / "just 1, 3, 5" / "none").

**Minimum total: 8 standards** (always-on + core minimum). Typical: 12-18. Maximum: 25.

**IMPORTANT: Err on the side of including MORE standards, not fewer.** A missing standard leads to code that violates project conventions (costly to fix later). An extra standard costs only a few tokens of context. When in doubt, include it.

If you find fewer than 8 total, re-scan the index — you likely missed cross-cutting concerns (testing, error handling, performance, accessibility, documentation).

### Step 5: Inject Based on Scenario

Format the output differently based on the detected scenario:

---

#### Scenario: Conversation

Read the standards and announce them:

```
I've read the following standards as they are relevant to what we're working on:

--- Standard: api/response-format ---

[full content of the standard file]

--- End Standard ---

--- Standard: api/error-handling ---

[full content of the standard file]

--- End Standard ---

**Key points:**
- All API responses use { success, data, error } envelope
- Error codes follow AUTH_xxx, DB_xxx pattern
```

---

#### Scenario: Creating a Skill

First, use AskUserQuestion to determine how to include the standards:

```
How should these standards be included in your skill?

1. **References** — Add @ file paths that point to the standards (keeps skill lightweight, standards stay in sync)
2. **Copy content** — Paste the full standards content into the skill (self-contained, but won't update if standards change)

Which approach? (1 or 2)
```

**If References (option 1):**

```
Be sure to include references to the following standards files in the appropriate location in the file(s) that make up this skill:

@agent-os/standards/api/response-format.md
@agent-os/standards/api/error-handling.md
@agent-os/standards/global/naming.md

These standards cover:
- API response envelope structure, status codes
- Error codes, exception handling, error responses
- File naming, variable naming conventions
```

**If Copy content (option 2):**

```
Include the following standards content in your skill:

--- Standard: api/response-format ---

[full content of the standard file]

--- End Standard ---

--- Standard: api/error-handling ---

[full content of the standard file]

--- End Standard ---

These standards cover:
- API response envelope structure, status codes
- Error codes, exception handling, error responses
- File naming, variable naming conventions
```

---

#### Scenario: Shaping/Planning

First, use AskUserQuestion to determine how to include the standards:

```
How should these standards be included in your plan?

1. **References** — Add @ file paths that point to the standards (keeps plan lightweight, standards stay in sync)
2. **Copy content** — Paste the full standards content into the plan (self-contained, but won't update if standards change)

Which approach? (1 or 2)
```

**If References (option 1):**

```
Be sure to include references to the following standards files in the appropriate location in the plan we're building:

@agent-os/standards/api/response-format.md
@agent-os/standards/api/error-handling.md
@agent-os/standards/global/naming.md

These standards cover:
- API response envelope structure, status codes
- Error codes, exception handling, error responses
- File naming, variable naming conventions
```

**If Copy content (option 2):**

```
Include the following standards content in your plan:

--- Standard: api/response-format ---

[full content of the standard file]

--- End Standard ---

--- Standard: api/error-handling ---

[full content of the standard file]

--- End Standard ---

These standards cover:
- API response envelope structure, status codes
- Error codes, exception handling, error responses
- File naming, variable naming conventions
```

---

### Step 6: Surface Related Skills (Conversation scenario only)

When in conversation scenario, check if `.claude/skills/` exists and contains related skills:

```
Related Skills you might want to use:
- create-api-endpoint — Scaffolds new API endpoints following these standards
```

Don't invoke skills automatically — just surface them for awareness.

---

## Explicit Mode

When arguments are provided, skip the suggestion step but still detect scenario.

### Step 1: Detect Scenario

Same as auto-suggest mode.

### Step 2: Parse Arguments

Arguments can be:
- **Folder name** — `api` → inject all `.md` files in `agent-os/standards/api/`
- **Folder/file** — `api/response-format` → inject `agent-os/standards/api/response-format.md`
- **Root folder** — `root` → inject all `.md` files directly in `agent-os/standards/` (not in subfolders)
- **Root file** — `root/naming` → inject `agent-os/standards/naming.md`

Multiple arguments inject multiple standards.

### Step 3: Validate

Check that specified files/folders exist. If not:

```
Standard not found: api/nonexistent

Available standards in api/:
- response-format
- error-handling
- authentication

Did you mean one of these?
```

### Step 4: Inject Based on Scenario

Same formatting as auto-suggest mode, based on detected scenario.

---

## Tips

- **Run early** — Inject standards at the start of a task, before implementation
- **Be specific** — If you know which standards apply, use explicit mode
- **Check the index** — If suggestions seem wrong, run `/index-standards` to rebuild
- **Keep standards concise** — Injected standards consume tokens; shorter is better

## Integration

This command is called internally by `/shape-spec` to inject relevant standards during planning. You can also invoke it directly anytime you need standards in context.
