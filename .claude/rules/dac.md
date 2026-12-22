# DAC (Documentation-as-Context): AI Knowledge Engine

When a project has a `/docs` folder, these principles apply:

- **DAC philosophy:** If it's not in `/docs`, it doesn't exist for AI reasoning. Documentation is working memory, not afterthought.
- **`index.yml` first:** Always check `docs/index.yml` (the Master Map) before deep-searching `/docs`. It controls context loading order.
- **Technical Inventory (DRY Guard):** All DB functions, triggers, hooks, and API endpoints must be registered in `architecture/technical-inventory/`. Check inventory before creating new logic. **After creating new artifacts, update the inventory immediately**: enforced by `.claude/rules/technical-inventory-sync.md`.
- **Logic Guardian:** Before implementing business logic, check `context/` for domain rules and state transitions. If you detect undocumented thresholds, calculations, permissions, or state changes: **STOP and flag** to the user before proceeding.
- **DAC Sync post-feature (obligatorio):** 1–2 docs pequeñas → actualizar en el main thread. 3+ archivos o cambios arquitectónicos → batch deliberado. Sin estructura DAC → bootstrap primero.
- **Doc-sync scope:** cubre technical inventory + app-snapshot (features, routes, models, integrations) + CHANGELOG (merged PRs) + feature docs + infrastructure + testing. Detecta `docs-local/` primero, cae a `docs/`. También marca conocimiento sin documentar para captura.
- **Conocimiento verbal:** cuando el user mencione una business rule, threshold, fórmula o decisión que no está en `docs/`, sugerir capturarla en `docs/`. Ejemplos: "la plataforma cobra 15%", explicación de cómo funciona algo durante debugging, decisión arquitectónica en conversación.
- **Structure (5-level depth, L5 frontmatter, `tech:` / `TECH:` match, kebab-case names):** read `docs/architecture/standards/docs-guidelines.md` § Key Rules before creating, editing, moving or reviewing a DAC doc or an `index.yml` entry.
