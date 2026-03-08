# Mutation Input Validation

Validate mutation inputs with Zod at the system boundary (user input, external APIs).
Skip validation for internal/trusted data flows.

## When to Validate

| Source | Validate? | Why |
|--------|-----------|-----|
| Form submission | Yes | User input is untrusted |
| External webhook | Yes | External data is untrusted |
| Internal hook-to-hook | No | Already typed by TypeScript |
| Admin action with typed params | Light | `.parse()` the critical fields only |

## Pattern

```ts
// Schema at module scope — reusable, testable
const createResourceSchema = z.object({
  title: z.string().min(1).max(200),
  price: z.number().min(0),
  seller_id: z.string().uuid(),
});

// In useMutation — type as `unknown` only when input comes from forms/external
mutationFn: async (input: unknown) => {
  const validated = createResourceSchema.parse(input);
  const { data, error } = await supabase.rpc('create_resource', validated);
  if (error) throw error;
  return data;
},
```

## Rules

- Define schemas at module scope (reusable, testable)
- Schemas live in `src/lib/schemas/` or co-located with the hook
- Reuse base schemas with `.extend()` / `.pick()` / `.omit()`
- Validate what matters: IDs, amounts, required strings. Don't over-constrain optional fields
- Let the DB enforce uniqueness/foreign keys — Zod handles shape, not business rules

## Anti-patterns

```ts
// BAD: no validation on user input
mutationFn: async (input: CreateResourceInput) => {
  await supabase.rpc('create_resource', input);
}

// BAD: over-validation on internal data
// (adding Zod to every internal function call creates noise, not safety)
function updateLocalState(data: Resource) {
  resourceSchema.parse(data); // unnecessary — already typed
}

// GOOD: validate at the boundary, trust internally
mutationFn: async (input: unknown) => {
  const validated = createResourceSchema.parse(input);
  updateLocalState(validated); // no re-validation needed
}
```

Pareto principle: validate the 20% of inputs that prevent 80% of data corruption.
