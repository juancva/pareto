# State Management: Decision Tree

Each type of data has its ideal "home". Using the wrong one creates bugs and complexity.

> **Analogía:** Como elegir transporte — bicicleta para cerca (useState), carro para la ciudad (React Query), avión para otro país (Zustand). Cada tipo de "estado" tiene su vehículo ideal.

## Decision Table

| State type                    | Tool                         | Example                                        |
| ----------------------------- | ---------------------------- | ---------------------------------------------- |
| Server data (fetch/cache)     | React Query (TanStack Query) | Products list, user profile, order history     |
| Form inputs                   | React Hook Form + Zod        | Login form, checkout form, settings            |
| URL-shareable state           | URL searchParams             | Filters, pagination, search query, active tab  |
| Local UI state                | useState                     | Modal open/close, hover, accordion             |
| Global client state (complex) | Zustand                      | Shopping cart, multi-step wizard, file uploads |
| Theme / Auth / Config         | React Context                | Current user, theme, locale                    |

## Flow Chart

```
Is it server data? ──YES──▶ React Query
       │ NO
       ▼
Is it form input? ──YES──▶ React Hook Form
       │ NO
       ▼
Should it survive page refresh / be shareable? ──YES──▶ URL searchParams
       │ NO
       ▼
Is it used by many components? ──YES──▶ Context (static) or Zustand (dynamic)
       │ NO
       ▼
useState (local UI)
```

## URL State Patterns (Pagination, Filters, Search)

> For the full URL state management guide (nuqs, pagination, filters, security), see `url-state-management`.
> This section provides the high-level decision tree; the dedicated standard has implementation details.

> **Para novatos:** Si pones el número de página en useState, el usuario pierde su posición al refrescar. Si lo pones en la URL (`?page=2&search=shoes`), puede compartir el link y el botón "atrás" del browser funciona.

```ts
// Next.js App Router: read from searchParams
export default function ProductsPage({
  searchParams,
}: {
  searchParams: { page?: string; search?: string; sort?: string };
}) {
  const page = Number(searchParams.page) || 1;
  const search = searchParams.search ?? "";
  const sort = searchParams.sort ?? "newest";
  // Pass to React Query as queryKey
}
```

```ts
// Update URL without full page reload
import { useRouter, useSearchParams } from "next/navigation";

function useUrlState() {
  const router = useRouter();
  const searchParams = useSearchParams();

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`?${params.toString()}`);
  }

  return { searchParams, setParam };
}
```

### What Goes in URL vs What Doesn't

| In URL (shareable) | NOT in URL (ephemeral)          |
| ------------------ | ------------------------------- |
| Page number        | Loading spinner state           |
| Search query       | Error messages                  |
| Active filters     | Modal open/close                |
| Sort order         | Hover state                     |
| Active tab         | Form draft (use sessionStorage) |

## Rules

- **Never** put server data in useState — always React Query
- **Never** put form state in React Query — use React Hook Form
- **URL state first** for anything the user might want to share or bookmark (filters, search, page number)
- **Context** for data that changes rarely (theme, auth, locale) — frequent changes cause unnecessary re-renders
- **Zustand** when client state is complex (multiple actions, derived values) and NOT server data
- **useState** only for ephemeral UI (open/close, hover, animation state)
- **URL changes → React Query refetch** — use searchParams in queryKey for automatic sync
