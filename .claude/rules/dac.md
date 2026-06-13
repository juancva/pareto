# DAC (Documentation-as-Context) — AI Knowledge Engine

When a project has a `/docs` folder, these principles apply:

- **DAC philosophy:** If it's not in `/docs`, it doesn't exist for AI reasoning. Documentation is working memory, not afterthought.
- **`index.yml` first:** Always check `docs/index.yml` (the Master Map) before deep-searching `/docs`. It controls context loading order.
- **5-Level Depth:** Atomize information — L1 (Category: `architecture/`) → L2 (Domain) → L3 (Sub-domain) → L4 (Module) → L5 (Atomic file with pure rules). Prevents context dilution.
- **Frontmatter:** Every L5 atomic file needs YAML header: `TITLE`, `AI_CONTEXT` (loading instruction), `DEPENDENCIES` (relative paths for AI navigation), `TECH` (technology classification array).
- **Technology classification (`tech:`):** Every doc and index.yml entry must include `tech:` (array). First value = primary owner. Values are project-specific (e.g., xano, bubble, supabase, nextjs, stripe, domain). `TECH:` in frontmatter must match `tech:` in index.yml. New values = match integration folder name. Set `tech:` on every new index.yml entry and `TECH:` in frontmatter (must match).
- **Technical Inventory (DRY Guard):** All DB functions, triggers, hooks, and API endpoints must be registered in `architecture/technical-inventory/`. Check inventory before creating new logic. **After creating new artifacts, update the inventory immediately** — enforced by `.claude/rules/technical-inventory-sync.md`.
- **Logic Guardian:** Before implementing business logic, check `context/` for domain rules and state transitions. If you detect undocumented thresholds, calculations, permissions, or state changes: **STOP and flag** to the user before proceeding.
- **DAC Sync post-feature (obligatorio):** 1–2 docs pequeñas → actualizar en el main thread. 3+ archivos o cambios arquitectónicos → batch deliberado. Sin estructura DAC → bootstrap primero.
- **Doc-sync scope:** cubre technical inventory + app-snapshot (features, routes, models, integrations) + CHANGELOG (merged PRs) + feature docs + infrastructure + testing. Detecta `docs-local/` primero, cae a `docs/`. También marca conocimiento sin documentar para captura.
- **Conocimiento verbal:** cuando el user mencione una business rule, threshold, fórmula o decisión que no está en `docs/`, sugerir capturarla en `docs/`. Ejemplos: "la plataforma cobra 15%", explicación de cómo funciona algo durante debugging, decisión arquitectónica en conversación.
- **No AI slop in structure:** Semantic `kebab-case` names (no numbered prefixes — `index.yml` controls priority). Minimal emojis (only ✅❌⚠️ as functional markers).
- **Master standards:** Full DAC methodology documented in `docs/architecture/standards/docs-guidelines.md`.
