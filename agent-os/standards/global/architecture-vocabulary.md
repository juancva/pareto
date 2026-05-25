---
name: Architecture Vocabulary
description: Shared vocabulary for architecture discussions (module, interface, depth, seam, adapter, leverage, locality). Replaces overloaded terms (component, service, API, boundary).
domain: global
tech: [global]
status: active
---

# Architecture Vocabulary

Vocabulario compartido obligatorio cuando se discute arquitectura. NO substituir por
"component", "service", "API", "boundary" (estos estan sobrecargados o tienen
significado distinto en DDD/infra).

Fuentes: John Ousterhout (A Philosophy of Software Design) y Michael Feathers
(Working Effectively with Legacy Code), adaptado al ecosistema Next.js + Supabase.

## Terminos

**Module**: Cualquier unidad con interface e implementacion. Scale-agnostic: aplica
igual a una function, class, package, o slice vertical que atraviesa multiples capas.
En este monorepo: `packages/*` son modulos naturales.

**Interface**: Todo lo que un caller debe saber para usar el modulo correctamente.
Incluye el type signature, pero tambien: invariants, ordering constraints, error modes,
configuracion requerida, y performance characteristics. La interface ES la superficie
de test.

**Implementation**: El codigo interno del modulo. El caller no deberia necesitar
leerlo para usar el modulo correctamente.

**Depth**: Leverage de la interface. Cuanta behavior puede ejercer un caller (o un test)
por unidad de interface que debe aprender. Deep = mucha behavior detras de una interface
chica. Shallow = interface casi tan compleja como la implementacion.

**Seam** (Feathers): Lugar donde se puede alterar el behavior sin editar el codigo
in-place. Usar **seam**, NO "boundary" (overloaded con DDD bounded context).

**Adapter**: Cosa concreta que satisface una interface en un seam. Describe el rol
(que slot llena), no la sustancia (que tiene adentro).

**Leverage**: Lo que los callers obtienen de la depth. Mas capability por unidad de
interface a aprender.

**Locality**: Lo que los maintainers obtienen de la depth. Cambios, bugs, conocimiento,
y verificacion se concentran en un lugar en vez de esparcirse por todos los callers.

## Principios

- **Depth es una propiedad de la interface, no de la implementacion.** Una funcion
  de 500 lineas puede ser deep si su interface es chica y su behavior es rico.
- **Deletion test**: imagina eliminar el modulo. Si la complejidad desaparece, era
  pass-through. Si reaparece en N callers, el modulo estaba ganando su lugar.
- **La interface ES la superficie de test.** Testear implementation details en vez
  de la interface = tests fragiles que se rompen en refactors.
- **One adapter = seam hipotetico. Two adapters = seam real.** NO introducir un
  port/interface con un solo adapter: es over-engineering.
- **Seam as a reversibility lever.** When two viable, real options exist and you cannot
  choose cheaply now, place a seam at that point: the decision becomes a flag/config in ONE
  place, not a commitment spread across the code. The seam turns a hard-to-change decision
  into an easy-to-change one. This is the POSITIVE reason to introduce a seam (not only "to
  scale"). It respects the rule above: two real adapters justify it; one hypothetical does not.
- **Seam + stub (only when warranted).** Sometimes the seam pairs with a stub (placeholder)
  behind it while the real adapter arrives. Valid ONLY if the second adapter is real/near; a
  stub for an imagined future violates YAGNI. Example: a `getEmailLink()` that today reads from
  Mailpit (a real adapter) and tomorrow can read from Resend (a real adapter) = a real seam;
  tests plug into the interface and never know which adapter sits behind it.

## Relationships

- Module tiene exactamente una Interface.
- Depth es propiedad del Module, medida contra su Interface.
- Seam es donde vive la Interface del Module.
- Adapter sienta en el Seam y satisface la Interface.
- Depth produce Leverage (callers) y Locality (maintainers).

## Framings rechazados (NO usar)

- "Depth como ratio lineas-impl / lineas-interface": incentiva padding de implementacion.
- "Interface" como keyword TS `interface`: demasiado estrecho.
- "Boundary": overloaded con DDD bounded context. Usar "seam" o "interface".
- "Service": ambiguo (microservice? dependency injection service? supabase service?).

## Aplicacion en este monorepo

En Pareto/Next.js + Supabase:

| Capa | Ejemplos de modulos | Interface natural |
|------|---------------------|-------------------|
| `packages/hooks` | `useUsers`, `useAuditLogs` | Firma del hook + queryKey |
| `packages/utils` | `cn()`, `formatDate()` | Firma de funcion |
| `supabase/functions` | `send-email`, `stripe-webhook` | HTTP contract |
| RPCs | `get_users`, `upsert_legal_page` | Params + return shape |
| `lib/supabase/*` | `createClient`, `createServiceClient` | Que client variant expone |

La jerarquia RPC > EF > RH > SA define que interfaces existen en la capa de backend.
Ver `agent-os/standards/global/backend-layer-selection.md`.

## Cross-references

- Skill de deepening activo: `~/.claude/skills/improve-codebase-architecture/SKILL.md`
- Skill de audit read-only: `~/.claude/skills/architecture-review/SKILL.md`
- Companion files con detalle de deepening y design de interfaces en el skill activo.

## Examples

### GOOD: vocabulario correcto al discutir arquitectura

```
"El modulo `packages/hooks` tiene una interface shallow: expone `useUsers()` pero
filtra e inyecta el supabase client internamente. Deepening oportunidad: el seam
en el query key podria tener un adapter de test que devuelve fixtures."
```

### BAD: vocabulario sobrecargado que crea confusion

```
"El servicio de usuarios tiene un boundary con el API de Supabase. El componente
llama al servicio que llama al cliente."
// "service", "boundary", "component" son ambiguos o sobrecargados.
// Usar: module, seam, interface, adapter.
```
