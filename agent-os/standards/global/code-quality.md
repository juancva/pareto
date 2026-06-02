# Code Quality: RORO, comments, anti-slop

The KISS > YAGNI > DRY priority axis, composition over inheritance, and guard clauses / fail-fast live in `dev-principles.md` (canonical: anti-pattern lists + measurable-cost rule + platform adaptations). This standard covers the code-craft details that standard does not: RORO, comment policy, TODOs, and the anti-AI-slop checklist.

> KISS > YAGNI > DRY, guard clauses, fail-fast, composition: see `global/dev-principles`.

## RORO (Receive Object, Return Object)

```ts
// BAD: positional params unreadable
createOrder(id, items, null, true); // what's null? what's true?

// GOOD: object param, named properties
createOrder({ userId: id, items, coupon: null, rush: true });

// GOOD: return object, not throw
async function createOrder(input: CreateOrderInput): Promise<{ data: Order | null; error: string | null }>
```

- Object params when function has 3+ arguments
- Return `{ data, error }` for operations that can fail

## Comments policy

Comment the WHY, not the WHAT. Code should be self-explanatory.

### When to comment

| Comment type | When |
|-------------|------|
| Business rule | WHY this limit is 10, not 5 |
| Non-obvious workaround | WHY we do X instead of the obvious Y |
| External dependency context | WHY this API requires this specific format |
| Performance reason | WHY we cache here, not there |
| TODO with ticket | What needs to change and when |

```ts
// BAD: commenting the obvious
// Get the user's email
const email = user.email;

// BAD: restating the code
// Check if user is admin
if (user.role === 'admin') {

// BAD: changelog in comments
// v2.1: Changed from 5 to 10 on 2026-01-15 by Juan
const MAX_ITEMS = 10;
```

```ts
// GOOD: explaining WHY
// Supabase free plan limits to 500 realtime connections.
// We cap at 50 per user to leave room for background workers.
const MAX_CONNECTIONS_PER_USER = 50;

// GOOD: non-obvious workaround
// Radix UI portals race with React unmount causing removeChild errors.
useEffect(() => () => setOpen(false), []);

// GOOD: business rule
// Sellers must wait 7 days after account creation before listing.
// This prevents spam accounts from flooding the marketplace.
if (daysSinceCreated < 7) throw new Error('Account too new');
```

### TODOs

```ts
// TODO(#123): Migrate to cursor-based pagination when dataset exceeds 10K rows
// TODO: Remove after v2.0 launch — temporary backward compatibility
```

- Always include ticket number OR removal condition
- Never leave TODOs without context
- Review TODOs monthly — delete or create tickets for stale ones

### Comment rot prevention

- Update comments when you change the code — stale comments are worse than no comments
- Delete comments that describe deleted code
- If a comment contradicts the code, the comment is wrong — fix or delete it
- Public functions may have brief JSDoc for IDE tooltips — keep it one-liner

## Anti-AI-slop checklist

- No unnecessary comments (code should be self-explanatory)
- No defensive checks for impossible states
- No unused imports/variables/types
- No verbose error messages when a simple one suffices
- No abstractions with only one consumer
- Zero tolerance for commented-out code — delete it, Git has history

## Rules

- **RORO for 3+ params** — object in, `{ data, error }` out
- **WHY > WHAT** in comments — explain decisions, not mechanics
- **TODOs need context** — ticket number or removal condition
- **Zero tolerance for commented-out code** — Git has history
- See also: `dev-principles` for the KISS > YAGNI > DRY axis and guard clauses (canonical, not restated here)
- See also: `ai-balance` for when to relax these rules
- See also: `documentation-structure` for project-level docs (not code comments)
- See also: `response-shaping` for DTO tier naming and upfront type definitions
