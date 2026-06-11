---
paths: ["apps/mobile/**/*.ts", "apps/mobile/**/*.tsx"]
---

# Expo Env Prefix

Mobile env vars must use the `EXPO_PUBLIC_*` prefix — not `NEXT_PUBLIC_*` or `import.meta.env.*`. Full HOW: the `project-standards` skill (`monorepo-conventions`).

**NEVER** use `process.env.NEXT_PUBLIC_*` in `apps/mobile/**` — Expo only exposes `EXPO_PUBLIC_*` to the client bundle.
