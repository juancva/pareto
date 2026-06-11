# Pareto

Forkable Next.js + Supabase starter template. Cubre el 20-30% de funcionalidad comun
(auth, roles, admin, audit, org management) que aplica al 70-80% de apps SaaS/portals.
Dominio: configuracion de plataforma y gestion de usuarios, NO un dominio de negocio especifico.

## Glosario

| Termino | Que es | Detalle DAC |
|---------|--------|-------------|
| **User** | Identidad de autenticacion de Supabase Auth (`auth.users`). | docs/context/domain-rules/auth-flow.md |
| **Profile** | Extension del User con datos de producto (`profiles` tabla). Creado automaticamente en signup via trigger. | docs/context/data-dictionary/core-tables/users-profiles.md |
| **App Role** | Rol de plataforma en `profiles.app_role`: `admin` o `standard`. Controla acceso global. | docs/context/domain-rules/roles-permissions.md |
| **Org Role** | Rol dentro de una Organization en `profiles.org_role`: `owner`, `admin`, `member`. | docs/context/domain-rules/roles-permissions.md |
| **Organization** | Grupo de Profiles que comparten un espacio de trabajo (`organizations` tabla). | docs/context/domain-rules/multi-tenant-rules.md |
| **Admin** | Profile con `app_role = 'admin'`. Gestiona settings globales, audit logs, usuarios. | docs/context/domain-rules/roles-permissions.md |
| **Visitor** | User no autenticado. Sin session activa. | docs/context/domain-rules/auth-flow.md |
| **Auth Session** | Session activa de Supabase. Gestionada via `proxy.ts` (Next.js 16). | docs/context/domain-rules/auth-flow.md |
| **Audit Log** | Registro inmutable de accion de usuario (`audit_logs` tabla). Append-only. | docs/context/data-dictionary/core-tables/app-settings.md |
| **System Log** | Log tecnico de errores/eventos de servidor (`system_logs` tabla). Solo escribe via `log_event()` RPC. | - |
| **App Settings** | Configuracion global de la plataforma (`app_settings` tabla). Solo Admin puede escribir. | docs/context/data-dictionary/core-tables/app-settings.md |
| **Legal Page** | Pagina de contenido legal (TOS, Privacy) gestionada por Admin (`legal_pages` tabla). | - |
| **User Consent** | Registro de aceptacion de terminos legales por un User (`user_consents` tabla). | - |
| **Re-login candidate** | Auth route que vuelve a pedir credenciales (`/login`, `/sign-up`...). Prohibida como return-url: produciria un redirect loop. Opuesto: **Terminal auth route** (`/error`, `/sign-up-success`...), pagina final inofensiva, segura como return-url. Clasificacion en `apps/web/lib/auth/routes.ts`. | - |
| **Alertable error** | Error de servidor que ademas de escribirse en System Log debe pagear observability (PostHog) para ser alertable por un humano (ej. fallo de GDPR consent). Se declara con `logError(..., { alert: true })`; nunca con doble llamada manual logError+reportError. | - |
| **Email dispatch core** | Unica puerta de salida de email de la plataforma (Deno, `supabase/functions/_shared/`). Aplica la politica uniforme: idempotencia respaldada en `email_logs`, gate por clase de email (security = always_send), registro en `email_logs` SIEMPRE (auth incluido). Toda puerta nueva de envio es un adapter de este core; nunca un sender paralelo. | - |

_Avoid_: "member" para referirse a Profile en general (usar "Profile" o "User"); "member" es
un Org Role especifico. "client" o "customer" son terminos de negocio, no de esta plantilla.
"middleware" para session management: Pareto usa `proxy.ts`, no `middleware.ts` (Next.js 16).

## Relationships

- Un **User** tiene exactamente un **Profile** (creado automaticamente).
- Un **Profile** tiene un **App Role** y opcionalmente un **Org Role**.
- Un **Profile** puede pertenecer a cero o una **Organization** (via `org_role`).
- Una **Organization** tiene un **Owner** (Profile con `org_role = 'owner'`).
- Un **Admin** (Profile con `app_role = 'admin'`) puede leer todos los **Audit Logs**.
- Una **Auth Session** pertenece a un **User** y se refresca en cada request via `proxy.ts`.
- Un **System Log** es escrito por el servidor, nunca por el cliente.

## Architecture vocabulary

Vocabulario obligatorio cuando se discute arquitectura (nunca substituir por
"component", "service", "API", "boundary"; estos estan sobrecargados). Detalle
en `agent-os/standards/global/architecture-vocabulary.md`.

| Termino | Que es |
|---------|--------|
| **Module** | Unidad con interface + implementation. Scale-agnostic (function, package, vertical slice). |
| **Interface** | Todo lo que un caller debe saber: type signature, invariants, ordering, error modes, perf. |
| **Implementation** | Codigo interno del module; el caller no deberia necesitar leerlo. |
| **Depth** | Leverage de la interface. Deep = mucha behavior detras de una interface chica. |
| **Seam** | Lugar donde se puede alterar el behavior sin editar el codigo in-place. |
| **Adapter** | Cosa concreta que satisface una interface en un seam (rol, no sustancia). |
| **Leverage** | Lo que los callers ganan con la depth (mas capability por unidad de interface). |
| **Locality** | Lo que los maintainers ganan con la depth (cambios concentrados, no esparcidos). |
| **Live Query** | Mecanismo A de realtime en el RSC boundary (default universal): el client component lee el hook canonico de la entidad; el RSC siembra el cache (queryOptions factory + HydrationBoundary). Data mutable NUNCA viaja como prop RSC estatica a un client component. Exemplar: NavUser. |
| **Live Refresh** | Mecanismo B de realtime (solo superficies RSC-pure/anon): `RealtimeRefreshListener` escucha un broadcast y dispara `router.refresh()` debounced; la action mutadora usa `updateTag`. Nunca ambos mecanismos en la misma UI. Exemplar: legal pages. SSoT: `agent-os/standards/supabase/realtime-by-default.md` §"RSC boundary". |

_Avoid_: "component" (overloaded con UI component y DDD); "service" (microservice? DI service?
Supabase service-role?); "API" (REST? RPC? library API?); "boundary" (overloaded con DDD bounded
context). Usar siempre los terminos de la tabla.

## Flagged ambiguities

- "user" vs "profile": resuelto. User = identidad auth (Supabase). Profile = datos de producto.
  En codigo: usar `user` para `auth.users`, `profile` para la tabla `profiles`.
- "admin" (App Role) vs "admin" (Org Role): coexisten con distinto scope. App Admin gestiona
  la plataforma global; Org Admin gestiona su organizacion. Contexto determina cual.
- "roles table" fue eliminada (ADR-0028): org roles viven en `profiles.org_role`. No crear
  tabla `roles` de nuevo.
- "middleware" vs "proxy": Pareto usa `proxy.ts` (Next.js 16 convention), no `middleware.ts`.
  Son equivalentes en funcionalidad pero con API distinta. Ver ADR en CLAUDE.md.
