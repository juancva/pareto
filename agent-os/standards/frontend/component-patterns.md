# Component Patterns

Standards for building React components in this project (Next.js + shadcn/ui).

## Named exports — always

```tsx
// GOOD
export function LoginForm() { ... }

// BAD — makes refactoring harder
export default function LoginForm() { ... }
```

Exception: `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx` — Next.js requires default exports.

## Extensible component signature (shadcn pattern)

```tsx
// GOOD — extensible, accepts className and all HTML div props
export function MyCard({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  return <div className={cn("rounded-lg border", className)} {...props} />;
}

// BAD — locks out HTML attributes
export function MyCard({ title }: { title: string }) { ... }
```

## Always use cn() for className

```tsx
import { cn } from "@/lib/utils";

// GOOD — merges and dedupes Tailwind classes properly
<div className={cn("flex flex-col gap-4", isLoading && "opacity-50", className)} />

// BAD — Tailwind class conflicts won't resolve
<div className={`flex flex-col gap-4 ${className}`} />
```

## Async Server Components need Suspense

```tsx
// GOOD — Suspense boundary prevents the parent from blocking
<Suspense fallback={<div>Loading...</div>}>
  <AuthButton />   {/* async server component */}
</Suspense>

// BAD — the entire page waits for AuthButton to resolve
<AuthButton />
```

## Theme-dependent components need mounted state

```tsx
"use client";
import { useTheme } from "next-themes";

export function ThemeIcon() {
  const [mounted, setMounted] = useState(false);
  const { theme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted) return null; // render nothing on server

  return theme === "dark" ? <Moon /> : <Sun />;
}
```

## When to split a component

| Signal                                                       | Action                                      |
| ------------------------------------------------------------ | ------------------------------------------- |
| Component > 150 lines                                        | Split into smaller pieces                   |
| > 3 responsibilities (fetch + transform + render + validate) | Extract hooks/sub-components                |
| Same UI pattern used 3+ places                               | Extract reusable component                  |
| Same UI pattern used 2 places                                | Flag and ask (extract if clearly universal) |
| > 5 primitive props                                          | Group into object prop or compose           |

**Template/boilerplate exception:** In boilerplate projects, extract at 2 occurrences when the pattern is clearly universal (error states, loading states, empty states). Templates serve as foundations; downstream forks multiply every pattern.

## Prop drilling

```tsx
// BAD: prop drilling through 3+ levels
<Page user={user}>
  <Sidebar user={user}>
    <UserMenu user={user}>  {/* 3 levels deep = too much */}

// GOOD: Context or composition
<UserProvider value={user}>
  <Page>
    <Sidebar>
      <UserMenu />  {/* reads from context */}

// ALSO GOOD: composition pattern (children)
<Page>
  <Sidebar>
    <UserMenu user={user} />  {/* passed directly, no drilling */}
```

- Prop drilling OK for 1-2 levels
- At 3+ levels → use Context, composition, or restructure

## Margin-Free Components

Reusable components must not set their own external spacing. No `mt-*`, `mb-*`, `pt-*`, or `pb-*` on the component root. The parent composition wrapper controls gaps.

```tsx
// BAD — component owns external spacing; breaks when placed in a different context
export function AuditLogPagination() {
  return <nav className="flex items-center pt-4 ...">...</nav>;
}

// GOOD — margin-free; parent controls the gap
export function AuditLogPagination() {
  return <nav className="flex items-center ...">...</nav>;
}

// Parent uses a composition wrapper (Stack pattern)
<div className="flex flex-col gap-4">
  <div className="rounded-md border">
    <Table />
  </div>
  <AuditLogPagination />
</div>;
```

This is the same principle shadcn/ui follows. Applies to: pagination components, cards, form sections, banners, toolbars, any component used in multiple layouts.

**Allowed internal spacing:** padding INSIDE the component (e.g., `p-4` on a Card's content area, `px-2` on a nav) is fine. Only top/bottom external spacing is forbidden on the root element.

## Card Ownership

The parent composition layer decides whether to wrap content in a `<Card>`. Child components should NOT self-wrap in Card.

| Context               | Rule                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Account/settings tabs | Parent (`AccountTabs`, `AdminSettingsTabs`) wraps sections in Card when needed                              |
| Auth pages            | Card is an intentional visual choice per auth flow (bare for login/signup, Card for forgot/update-password) |
| Admin data pages      | Tables are never in Card (full-width). Toolbars are bare.                                                   |

**Exception:** Self-contained list components with their own header and items (e.g., a sessions list) may self-wrap if they are semantically complete units. Document the reason.

See `content-area-layout.md` Section 4 for full Card ownership rules by context.

## Rules

- **Named exports** for all components (except Next.js file conventions)
- **`ComponentPropsWithoutRef`** for wrapper components
- **`cn()`** for all className merging — never template literals
- **Suspense** for async server components
- **No business logic in presentational components** — container fetches data, passes clean props to UI
- **Shared components** in `src/components/`, feature-specific in `src/features/[name]/components/`
- See also: `useEffect-discipline` for when hooks need extraction
- See also: `react-anti-patterns` for common AI-generated component bugs

## Universal Component Pattern

In a monorepo with web and mobile apps, UI components are NOT shared. Hooks and logic ARE shared.

| Layer                            | Shared? | Where                                                                  |
| -------------------------------- | ------- | ---------------------------------------------------------------------- |
| UI components                    | No      | `apps/web/` uses shadcn/ui, `apps/mobile/` uses react-native-reusables |
| Hooks (data fetching, mutations) | Yes     | `packages/hooks/` (TanStack Query)                                     |
| Validators (Zod schemas)         | Yes     | `packages/validators/`                                                 |
| Types (DTOs, database types)     | Yes     | `packages/types/`                                                      |
| Platform-specific logic          | Split   | `.web.ts` / `.native.ts` extensions in `packages/db/`                  |

The `.web.ts` / `.native.ts` extension pattern lets bundlers (Metro for RN, Webpack/Turbopack for Next.js) resolve the correct file per platform automatically.

```
packages/db/
├── client.web.ts       Uses cookie-based Supabase client
├── client.native.ts    Uses expo-secure-store Supabase client
└── index.ts            Re-exports (bundler picks the right one)
```

Reference: `frontend/universal-component-pattern.md` (when created).
