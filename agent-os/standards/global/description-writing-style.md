# Description Writing Style

Write all descriptions as a senior developer would: clear, professional, easy to understand.

```
// BAD
// This function is used to return the sessions that have been paginated
// Helper function for session operations
// Handles the main flow

// GOOD
// Returns paginated sessions filtered by provider and status
// Validates session status transition from "requested" to "confirmed"
// Creates a new therapy session booking with provider and dependent
```

## Principles

### 1. Plain professional English

- Use industry terms (idempotent, paginated, webhook, auth guard)
- Keep grammar simple -- a non-native speaker should understand on first read
- No complex sentence structures or unnecessary jargon

### 2. Active voice, present tense

- Start with a verb: "Returns...", "Creates...", "Validates...", "Checks..."
- Describe what the code does right now, not what it "is used for"

```
// BAD
// This endpoint is responsible for returning the provider's sessions
// GOOD
// Returns the provider's sessions filtered by status and date range
```

### 3. What + Why (when non-obvious)

- Always say what it does
- Add why only when the reason is not obvious from context
- Reference ADR or business rule when the logic comes from a domain decision

```
// OK (why is obvious)
// Returns active sessions for provider

// BETTER (why is not obvious -- explains the business rule)
// Excludes dismissed sessions to prevent re-showing declined matches

// WITH REFERENCE
// Caps batch delete at 2000 rows per call (see ADR-003: bulk operation limits)
```

### 4. AI-searchable keywords

- Include entity name, action, and domain
- AI agents search descriptions to find relevant code -- vague descriptions make code invisible

```
// BAD
// Handles the main flow

// GOOD
// Creates a new therapy session booking with provider and dependent
```

### 5. Concise but complete

- One to two sentences max
- Include important details (auth requirements, side effects, return shape)
- Skip things obvious from the code itself

```
// BAD (too verbose)
// This function takes a session ID as input, looks up the session in the
// database, validates that the session exists, checks if the provider is
// authorized, and then returns the session details.

// GOOD (concise, key details included)
// Returns session details with provider and dependent. Requires auth provider to own the session.
```

### 6. No vague language

- Never "processes the request", "handles the data", "helper function for X"
- Be specific: what entity, what operation, what output

```
// BAD
// Helper function for session operations
// Processes the incoming data

// GOOD
// Validates session status transition from "requested" to "confirmed"
// Normalizes provider insurance list to match Xano enum format
```

## Anti-patterns

- "Helper function for X" -- say what it does, not its role
- "This endpoint is responsible for..." -- drop the preamble, start with verb
- "Used by the system to..." -- passive and vague
- Copy-paste descriptions from similar functions without adapting
- Jargon without context ("hydrates the aggregate root")
- Restating the code ("gets the user" on a `db.get user` step) -- only comment the why

## Applies to

- Function/endpoint header comments
- Step-level `// why` comments inside code blocks
- `docs` property on critical functions
- Technical inventory entries
- Documentation descriptions (index.yml context fields, app-snapshot entries)
- Platform-specific docs fields (Xano Dashboard, Supabase comments)

## Rules

- **Active verb first** -- every description starts with a present-tense verb
- **1-2 sentences max** -- concise but complete
- **Entity + action + domain** -- AI-searchable by design
- **Why only when non-obvious** -- reference ADR or business rule, don't explain obvious logic
- **No vague language** -- specific entity, operation, output
- **ASCII-only** -- no em dashes, curly quotes, or unicode in code comments
- See also: `code-quality` for when to comment (WHY vs WHAT policy)
- See also: `xs-description-quality.md` (user-level rule) for detection and enforcement
