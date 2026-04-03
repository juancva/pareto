# Project Structure: Feature-First

Organize by feature, not by file type.

## Structure

```
src/
├── features/           # Each feature = independent mini-app
│   ├── auth/
│   │   ├── components/ # Components exclusive to auth
│   │   ├── hooks/      # Hooks exclusive to auth
│   │   ├── schemas/    # Zod schemas for auth
│   │   └── index.ts    # Barrel export (public API)
│   ├── products/
│   └── payments/
├── components/
│   └── ui/             # shadcn/ui + shared components
├── hooks/              # Shared hooks across features
├── lib/                # Pure utilities (non-React)
├── config/             # Constants, env validation
├── types/              # Global shared types
└── app/ or pages/      # Routes (Next.js) or pages (Vite)
```

## Import organization

### Path aliases (obligatorio)

```ts
// BAD: relative path hell
import { Button } from "../../../components/ui/button";

// GOOD: path alias
import { Button } from "@/components/ui/button";
```

### Import order

```ts
// 1. External packages (React, libraries)
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

// 2. Internal modules (path alias)
import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth";
import { formatPrice } from "@/lib/utils";

// 3. Types (type-only imports)
import type { Product } from "@/types";

// 4. Styles / assets (if any)
import "./styles.css";
```

## Rules

- **Feature folder** = components, hooks, schemas used ONLY by that feature
- **Promote to shared** when two features need something → `src/components/`, `src/hooks/`, `src/lib/`
- **Max 2 nesting levels** inside features (`features/auth/components/LoginForm.tsx` = OK, deeper = NO)
- **Barrel exports (`index.ts`)** only at feature root, not in subfolders
- **Never import from another feature's internal folders** — only from its `index.ts`
- **Path alias `@/`** — never use relative paths going up more than 1 level (`../ok.ts` fine, `../../no.ts` bad)
- **`import type`** for types that don't need runtime — reduces bundle size
- **Import specific:** `from '@/components/ui/button'` not `from '@/components/ui'`

## Monorepo Variant

In a Turborepo monorepo, feature-first still applies within each app (`apps/web/`, `apps/mobile/`), but shared logic lives in `packages/`.

```
apps/web/src/features/auth/     Feature-first inside the web app
apps/mobile/src/features/auth/  Feature-first inside the mobile app
packages/hooks/                 Shared TanStack Query hooks (both apps consume)
packages/validators/            Shared Zod schemas
packages/types/                 Shared TypeScript types
packages/utils/                 Shared utilities (cn, formatters)
```

Rules for packages:

- A package exports via barrel `index.ts` at its root. Apps import from `@repo/hooks`, `@repo/validators`, etc.
- Feature-specific code stays inside the app. Only promote to a package when both apps need it.
- Each package has its own `tsconfig.json` extending `packages/config/tsconfig.base.json`.
- Path aliases inside apps use `@/` (same as single-app). Cross-package imports use the workspace name (`@repo/*`).
