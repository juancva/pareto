---
paths: ["packages/**/*.native.ts", "packages/**/*.native.tsx", "packages/**/*.web.ts", "packages/**/*.web.tsx", "apps/*/lib/**/*.native.ts", "apps/*/lib/**/*.web.ts"]
---

# Platform File Pair

Creating a `.native.ts(x)` or `.web.ts(x)` requires a counterpart + shared base types. Full HOW: the `project-standards` skill (`monorepo-conventions`).

**Inviolable:** every `.native.ts(x)` needs a `.web.ts(x)` counterpart (and vice versa) or a documented single-platform comment.
