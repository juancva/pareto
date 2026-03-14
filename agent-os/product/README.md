# agent-os/product/

Planning context for `/shape-spec` y `/plan-product`. Los archivos **canónicos viven en `docs/product/`** — este directorio contiene symlinks que los exponen al workflow de agent-os.

| Symlink aquí | Apunta a | Propósito en agent-os |
|---|---|---|
| `mission.md` | `docs/product/mission.md` | Por qué existe el producto, target users, problema |
| `tech-stack.md` | `docs/product/tech-stack.md` | Stack tecnológico + fases de adopción |
| `roadmap.md` | `docs/product/roadmap.md` | Fases 1/2/3 a alto nivel |

## Archivos que viven solo en docs/product/ (NO symlinked aquí)

| Archivo | Propósito | Cadencia |
|---------|---------|----------|
| `app-snapshot.md` | Qué hace la app HOY (estado implementado) | Cada feature (vía `/ship-feature`) |
| `roadmap-ideas.md` | Backlog detallado con lifecycle status + cobertura | Al agregar/cambiar features |

Estos archivos son de instancia — cambian frecuentemente y no son inputs del proceso de planning de agent-os.

## Por qué esta estructura

`/shape-spec` lee `agent-os/product/` para alinear specs con la visión del producto. Los 3 archivos de planning deben ser accesibles desde aquí, pero vivir en `docs/` como fuente canónica (SSoT bajo el árbol DAC).

Editar desde cualquier path (`agent-os/product/mission.md` o `docs/product/mission.md`) modifica el mismo archivo.
