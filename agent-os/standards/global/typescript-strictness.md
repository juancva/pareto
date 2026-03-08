# TypeScript: Strict Mode Always

`"strict": true` is the baseline. These additional flags catch the most common real-world bugs.

## tsconfig.json (non-negotiable)

```jsonc
{
  "compilerOptions": {
    // Next.js baseline
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "noEmit": true,
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./*"] },

    // Strictness
    "strict": true,                              // baseline (7 flags)
    "noUncheckedIndexedAccess": true,            // ← most impactful, not in strict
    "noImplicitReturns": true,                   // all code paths must return a value
    "noFallthroughCasesInSwitch": true,          // switch cases must break or return
    "forceConsistentCasingInFileNames": true
  }
}
```

## noUncheckedIndexedAccess

The most impactful flag not in `strict: true`. Array/object access returns `T | undefined`.

```ts
// BAD — common crash source
const users = ['Alice', 'Bob']
const first = users[0]    // type: string
first.toUpperCase()       // crashes if array is empty

// GOOD — forced safety
const first = users[0]    // type: string | undefined
first?.toUpperCase()      // safe
```

## `satisfies` over `as`

```ts
// BAD: 'as' silently hides errors
const config = { api: 'https://...' } as Config;

// BAD: annotation widens — config.theme is now `string`, not `"dark"`
const config: Record<string, string> = { theme: 'dark' }

// GOOD: 'satisfies' validates shape AND keeps literal types
const config = {
  theme: 'dark',
  lang: 'en',
} satisfies Record<string, string>

config.theme // type: "dark" (literal), not string
```

Use `satisfies` for route maps, i18n dictionaries, config objects.

## Type Narrowing (not `any`)

```ts
// BAD
function process(data: any) { return data.name; }

// GOOD
function process(data: unknown) {
  if (typeof data === 'object' && data !== null && 'name' in data) {
    return (data as { name: string }).name;
  }
  throw new Error('Invalid data shape');
}
```

## Zod for runtime validation

TypeScript = compile time. Zod = runtime. Use Zod at system boundaries.

```ts
import { z } from 'zod'

const userSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['admin', 'user']),
})

type User = z.infer<typeof userSchema> // derive type — no separate interface

const result = userSchema.safeParse(rawApiResponse)
if (!result.success) {
  console.error(result.error.flatten())
  return null
}
const user = result.data // fully typed as User
```

## Rules

| Do | Don't |
|----|-------|
| `unknown` + type narrowing | `any` (ever) |
| `satisfies` for type checking | `as` for type assertions |
| `Record<string, never>` for empty objects | `{}` as a type |
| Explicit return types on exported functions | Implicit returns on public API |
| Discriminated unions for variants | Optional fields + manual checks |

- **When `as` is acceptable:** test files (mocking partial objects), wrong third-party types — always add a comment explaining why
- **Zod at boundaries:** Server Action inputs, API route inputs, external API responses, URL search params
- See also: `env-management` for env var validation with Zod + t3-env
- See also: `form-patterns` for Zod schema shared between client and server
