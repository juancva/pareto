---
name: CONTEXT.md Format
description: CONTEXT.md format for domain glossary at repo root. Short index of canonical domain terms so AI uses consistent vocabulary in code. Full detail in DAC docs/context/.
domain: global
tech: [global]
status: active
---

# CONTEXT.md Format

CONTEXT.md vive en la raiz del proyecto (junto a CLAUDE.md). Es el **indice corto** del
glosario del dominio. NO contiene detalle completo: para eso vive el DAC en `docs/context/`.

Tipico tamano: 50-100 lineas. Si crece a 200+, dividir por bounded context (ver Multi-context).

## Estructura obligatoria

```md
# {Project Name}

{1-2 frases describiendo el dominio del producto.}

## Glosario

| Termino | Que es | Detalle DAC |
|---------|--------|-------------|
| **Customer** | Persona que compra. | docs/context/data-dictionary/core-tables/customer.md |
| **Order** | Compra confirmada por un Customer. | docs/context/data-dictionary/core-tables/order.md |

_Avoid_: "client" (usar Customer), "user" (ambiguo, ver nota abajo).

## Relationships

- Un **Customer** tiene muchos **Orders**.
- Un **Order** tiene exactamente un **Customer**.

## Flagged ambiguities

- "user" se usaba para Customer y Provider: resuelto, son entidades distintas.
- "appointment" vs "session": resuelto. Canonical: Session.
```

Referencia completa del formato, con Multi-context y ejemplos:
`~/.claude/skills/grill-me/CONTEXT-FORMAT.md`

## Reglas

- Una linea por termino. Si requiere mas, va al DAC. CONTEXT.md es indice.
- Pointer obligatorio al DAC cuando exista detalle completo.
- Avoid section: sinonimos a evitar (no solo flagear: explicar por que).
- Relationships con cardinalidad ("Un X tiene muchos Y"). Usar **bold** en terminos.
- Flagged ambiguities con resolucion, no solo el problema.
- Solo terminos del dominio del producto. NO terminos tecnicos generales (hooks, RPCs, timeouts).

## Cuando crear

Lazy: crear cuando el primer termino se resuelve durante `/grill-me --with-docs`.
NO generarlo escaneando el codebase de golpe: el costo de mantenerlo correcto sube.

## Multi-context

Si el proyecto tiene multiples bounded contexts (ej: monorepo con apps/web y apps/mobile
con dominios divergentes), usar `CONTEXT-MAP.md` en raiz con pointers a cada CONTEXT.md
por bounded context.

## Cuando promover entry a DAC

Si una entry crece a 5+ lineas o necesita ejemplos/edge cases, mover el detalle a DAC
(`docs/context/`) y dejar 1 linea + pointer en CONTEXT.md.

## Builder y Reviewer awareness

**Builders** deben leer CONTEXT.md (si existe) ANTES de escribir codigo. Usar los
terminos del glosario en variable names, function names, y comments.

**Reviewers** deben flaggear cuando el codigo introduce terminologia NO presente en
CONTEXT.md (terminology drift).

## Nota: diferencia con DAC

| | CONTEXT.md | DAC (docs/context/) |
|-|-----------|---------------------|
| Tamano | 50-100 lineas | Sin limite |
| Contenido | Indice: 1 linea/termino + pointer | Detalle: reglas, ejemplos, edge cases |
| Cuando leer | Siempre, inicio de cada tarea | Solo cuando el termino es relevante |
| Quien lo mantiene | `/grill-me --with-docs` inline | `/capture-knowledge`, `/update-docs` |

## Examples

### GOOD: glosario conciso con pointer

```md
## Glosario

| Termino | Que es | Detalle DAC |
|---------|--------|-------------|
| **Session** | Cita agendada entre proveedor y paciente. | docs/context/data-dictionary/session.md |
| **Provider** | Profesional de salud registrado. | docs/context/data-dictionary/provider.md |

_Avoid_: "appointment" (usar Session), "doctor" (usar Provider).
```

### BAD: definiciones largas en la tabla (va al DAC, no al indice)

```md
## Glosario

| Termino | Que es |
|---------|--------|
| **Session** | Una cita agendada entre un proveedor y un paciente. Tiene estados: scheduled, confirmed, in-progress, completed, cancelled. Se puede reagendar hasta 24h antes. Si se cancela con menos de 24h, aplica penalidad. Notifica por email en cada cambio de estado. |
```
