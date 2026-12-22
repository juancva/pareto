# Pareto

Forkable Next.js + Supabase starter template. Cubre el 20-30% de funcionalidad comun
(auth, roles, admin, audit, org management) que aplica al 70-80% de apps SaaS/portals.
Dominio: configuracion de plataforma y gestion de usuarios, NO un dominio de negocio especifico.

Este archivo solo define palabras. Como se construye: `PROJECT_STANDARDS.md`. Por que: `docs/adr/`.

## Glosario

- **User**: identidad de autenticacion. Quien inicia sesion.
- **Profile**: datos de producto de un User (nombre, avatar, roles). Se crea solo, en el signup.
- **Visitor**: persona sin sesion activa.
- **App Role**: rol de un Profile en toda la plataforma: `admin` o `standard`.
- **Organization**: grupo de Profiles que comparten un espacio de trabajo.
- **Org Role**: rol de un Profile dentro de su Organization: `owner`, `admin` o `member`.
- **Admin**: sin mas contexto, el Profile con App Role `admin`. Gestiona settings globales, usuarios y audit logs.
- **Auth Session**: sesion activa de un User.
- **Audit Log**: registro inmutable de quien hizo que. Es para personas y auditorias.
- **System Log**: registro tecnico de errores y eventos del servidor. Es para depurar.
- **App Settings**: configuracion global de la plataforma. Solo la escribe un Admin.
- **Legal Page**: pagina de contenido legal (Terms, Privacy) que edita un Admin.
- **User Consent**: prueba de que un User acepto una version de un documento legal.
- **Re-login candidate**: pagina de auth que vuelve a pedir credenciales (login, sign-up). Prohibida como
  return-url, porque produce un redirect loop.
- **Terminal auth route**: pagina de auth donde termina un flujo (error, signup exitoso). Segura como return-url.
- **Alertable error**: error de servidor que, ademas de quedar en el System Log, debe avisarle a una persona.
- **Live Query**: mecanismo de realtime por defecto. El componente cliente lee el hook canonico de la entidad
  y el servidor solo siembra el cache.
- **Live Refresh**: mecanismo de realtime para superficies que solo renderiza el servidor (legal, marketing). Un
  aviso hace que la pagina se vuelva a pedir. Nunca los dos mecanismos en la misma UI.

## Relaciones

- Un **User** tiene exactamente un **Profile**.
- Un **Profile** tiene un **App Role** y pertenece a cero o una **Organization**, nunca a varias. Dentro de ella
  tiene un **Org Role**.
- Una **Organization** tiene un **Owner** (Profile con Org Role `owner`).
- Un **Admin** puede leer todos los **Audit Logs**.
- Un **System Log** lo escribe el servidor, nunca el cliente.

## Palabras que se evitan

- "member" para hablar de un Profile en general: `member` es un Org Role.
- "client" o "customer": son terminos de negocio, no de esta plantilla.
- "middleware" para el manejo de sesion: aqui se llama proxy (convencion de Next.js 16).
- "component", "service", "API" y "boundary" al discutir arquitectura: significan varias cosas. Usa Module,
  Interface, Implementation, Depth, Seam, Adapter, Leverage y Locality, definidas en la skill `standards`
  (`architecture-fundamentals`).

## Ambiguedades resueltas

- "user" vs "profile": User es la identidad de auth; Profile son los datos de producto.
- "admin" (App Role) vs "admin" (Org Role): el primero gestiona la plataforma; el segundo, su Organization. Di
  "org admin" para el segundo.
- "roles" no es una entidad: cada rol es un atributo del Profile (ADR-0028).
