# Header Auth-Aware — Blueprint Boilerplate

## Context

El boilerplate tiene nav duplicado inline en `app/page.tsx` y `app/protected/layout.tsx`. No hay feature de header en el roadmap (solo "Dynamic Navigation from DB" como idea P2). Se necesita un Header responsive y auth-aware: muestra Login/Sign Up sin sesion, avatar + dropdown con sesion.

**Estado:** Feature fue implementada prematuramente en `feat/header-auth-aware` (commit `7069321`) sin pasar por el pipeline completo. **Accion: revertir el commit y dejar este plan como referencia completa para cuando se priorice.**

**Signup actual:** Solo pide email/password — `user_metadata` estara vacio. Las funciones de fallback manejan esto (email -> "U"). Avatar+nombre se poblaran cuando exista profile settings.

## Accion inmediata: Revert

```bash
git revert HEAD --no-edit   # revierte el commit feat(ui): add shared auth-aware header
```

Esto restaura: `components/auth-button.tsx`, `components/logout-button.tsx`, navs inline en page.tsx y protected/layout.tsx, y elimina los archivos nuevos del header.

## shadcn/ui Components disponibles (investigar antes de implementar)

### Ya instalados y usados en la implementacion previa
- `Avatar` + `AvatarImage` + `AvatarFallback` — avatar del usuario
- `DropdownMenu` — menu desktop del usuario
- `Sheet` — drawer mobile
- `Button` — botones auth + triggers
- `Separator` — divisor en menus

### NO instalados — evaluar antes de implementar
| Componente | Que hace | Cuando evaluarlo |
|---|---|---|
| **`navigation-menu`** | Links de navegacion con dropdowns/submenus | Si el header necesita nav links (Products, Docs, etc.) |
| **`menubar`** | Menu estilo app desktop con keyboard shortcuts | Si el boilerplate evoluciona a app-style |
| **`breadcrumb`** | Breadcrumb para paginas profundas | Cuando haya rutas nested |
| **`sidebar`** | Sidebar colapsable con SidebarProvider | Cuando se agreguen dashboards/admin |

### shadcn Blocks (templates completos)
- **`dashboard-01`** — Layout completo con sidebar + header + data table
- **`sidebar-03/07`** — Sidebar con submenus y colapso a iconos

### Supabase UI
- **No tiene** header/navbar components
- Tiene: Social Auth, Dropzone, Avatar Stack, Chat, Infinite Query Hook
- Para navegacion recomienda shadcn/ui

**Decision pendiente:** Evaluar si `navigation-menu` de shadcn deberia ser parte del header del boilerplate (para nav links extensibles) o si el approach actual (solo logo + auth) es suficiente para un starter.

## Gotchas de medprosshare (validados en produccion)

Conocimiento extraido de marketplace Vite+React+Supabase en produccion (~2025-2026). Verificar con docs oficiales actualizadas antes de implementar.

| # | Gotcha | Que pasa si no se aplica | Fix |
|---|--------|-------------------------|-----|
| 1 | **Radix Avatar fallback bug** | Initials no se muestran correctamente sin foto | Conditional render: `<div>` plano sin URL, `<Avatar>` con URL. NO usar `<Avatar>` + `<AvatarFallback>` solos |
| 2 | **Avatar key prop** | Avatar no se actualiza al subir/quitar foto | `key={avatarUrl \|\| 'no-avatar'}` fuerza re-render |
| 3 | **Stale data post-updateUser** | UI muestra data vieja despues de cambiar foto | Usar response de `updateUser()` directo, no `refreshUser()` |
| 4 | **Avatar removal** | Archivos huerfanos en storage | Set `avatar_url: null`, no borrar archivo (preserva historial) |
| 5 | **Display name null** | UI muestra "null null" o vacio | Fallback chain: fullName -> first -> last -> email -> "User" |
| 6 | **Initials edge cases** | Crash o string vacio con users sin nombre | 5-tier fallback hasta "U" |

> Gotchas 3 y 4 aplican cuando se implemente profile settings, no en este feature. Pero UserAvatar debe quedar preparado.

## Patrones tecnicos del boilerplate (contexto para AI)

### Auth en Server Components
- `getClaims()` de `lib/supabase/server.ts` — JWT-only, sin network call
- Claims contienen: `email`, `user_metadata` (first_name, last_name, avatar_url)
- Datos deben ser serializables para pasar a Client Components via props

### Tres clientes Supabase
- **Server** (`lib/supabase/server.ts`) — para Header (Server Component, lee claims)
- **Browser** (`lib/supabase/client.ts`) — para UserMenu/MobileNav (Client Component, signOut)
- **Proxy** (`lib/supabase/proxy.ts`) — solo para proxy.ts

### Responsive pattern
- Desktop: `hidden md:flex` — elementos visibles solo en md+
- Mobile: `md:hidden` — elementos visibles solo bajo md
- Mobile drawer: `Sheet` de shadcn (no custom drawer)

### Design system rules
- Semantic tokens only: `bg-muted`, `text-muted-foreground`, `border-foreground/10`
- Cero colores hardcodeados
- `cn()` para class merging
- Iconos: `lucide-react` (el set de shadcn)

## Fases de implementacion (para cuando se priorice)

### Pre-implementacion: Evaluacion de componentes
**ANTES de escribir codigo**, investigar:
1. Verificar gotchas 1 y 2 contra Radix Avatar docs actuales (puede estar corregido)
2. Evaluar `navigation-menu` de shadcn — decidir si el header incluye nav links o solo logo + auth
3. Verificar que `getClaims()` siga igual en la version actual de Supabase SDK
4. Decidir: header fijo (sticky) o estatico? Mobile-first o desktop-first?

### Phase 1: Utilidades + UserAvatar

**`lib/utils/user.ts`** — Funciones puras:
- `UserInfo` type: `{ email?, firstName?, lastName?, avatarUrl? }`
- `extractUserInfo(claims)` — mapea JWT claims a UserInfo (punto unico de mapping)
- `getInitials(info)` — 5-tier fallback: firstName+lastName -> first2chars -> last2chars -> email[0] -> "U"
- `getDisplayName(info)` — fullName -> firstName -> lastName -> email (antes de @) -> "User"

**`components/user-avatar.tsx`** — Client Component:
- Aplica gotcha #1 (Radix fallback bug) y #2 (key prop)
- Props: `avatarUrl?, initials, displayName?, size? ("sm"|"default"|"lg"), className?`
- Sin avatarUrl: `<div>` plano con `bg-muted text-muted-foreground`
- Con avatarUrl: `<Avatar key={avatarUrl}>` + `<AvatarImage>` + `<AvatarFallback>`

**Standards:** code-quality, naming-conventions, typescript-strictness, component-patterns, tailwind-design-tokens

### Phase 2: Header Components

**`components/header/user-menu.tsx`** (Client Component):
- shadcn `DropdownMenu` como base
- `UserAvatar` como trigger
- Items: displayName + email (label), separator, "Sign out"
- Sign out: `createClient()` browser + `signOut()` + `router.push("/auth/login")` + `router.refresh()`

**`components/header/mobile-nav.tsx`** (Client Component):
- shadcn `Sheet` como drawer mobile
- Props: `{ user: UserMenuProps | null }`
- Con sesion: avatar + info + sign out. Sin sesion: Sign in / Sign up buttons
- Oculto en `md:+`. Cierra al navegar (`onOpenChange`).

**`components/header/header.tsx`** (Server Component):
- `getClaims()` → `extractUserInfo()` → props serializables a client components
- Estructura: Logo | [nav links?] | ThemeSwitcher | Auth (UserMenu o Login/SignUp) | MobileNav
- NO necesita Suspense — getClaims() es decode sync de JWT

**Standards:** component-composition, responsive-design-patterns, accessibility-baseline, interactive-states, platform-first-ui, theme-dark-mode, modal-sheet-drawer-patterns, memory-leak-prevention, client-selection, session-proxy-pattern, auth-flow, security-first, nextjs-app-router-conventions

### Phase 3: Integracion + Cleanup

1. `app/layout.tsx` — Agregar `<Header />` dentro de ThemeProvider, antes de `{children}`
2. `app/page.tsx` — Eliminar nav duplicado + imports no usados. Mantener Hero + tutorial
3. `app/protected/layout.tsx` — Eliminar nav duplicado + imports no usados
4. Eliminar `components/auth-button.tsx` — reemplazado por Header
5. Eliminar `components/logout-button.tsx` — reemplazado por UserMenu
6. Mover ThemeSwitcher del footer al header
7. Extraer Footer a `components/footer.tsx` (duplicado en page.tsx y protected/layout.tsx)
8. NO eliminar `DeployButton` ni `EnvVarWarning` como archivos — pueden usarse en paginas internas

### Phase 4: Quality gates + docs

1. `npx tsc --noEmit && pnpm lint` — 0 errores
2. `/deslop` — limpiar slop
3. `/full-review` — hasta 7 reviewers
4. `/update-docs` — sync technical inventory, app-snapshot
5. `/sync-status` — sync con Linear
6. `/senior-commit` por cada fase

## Verificacion (test plan)

1. Navegar `/` sin sesion -> Login/Sign Up buttons visibles
2. Navegar `/` con sesion -> Avatar dropdown con email y sign out
3. Navegar `/protected` -> Mismo header, consistente
4. Viewport mobile -> Hamburger menu funciona, cierra al navegar
5. Sign out desde dropdown -> Redirect a `/auth/login`
6. Sign out desde mobile drawer -> Redirect a `/auth/login`
7. Dark mode toggle en header funciona
8. No queden navs duplicados en page.tsx ni protected/layout.tsx
9. Keyboard navigation funciona en dropdown y sheet
10. Screen reader: aria-labels correctos en avatar y menu button

## Critical files (referencia)

- `components/auth-button.tsx` — patron actual de getClaims() a reemplazar
- `components/logout-button.tsx` — patron actual de signOut a reemplazar
- `components/ui/avatar.tsx` — primitivos shadcn Avatar
- `components/ui/dropdown-menu.tsx` — primitivo shadcn DropdownMenu
- `components/ui/sheet.tsx` — primitivo shadcn Sheet
- `app/layout.tsx` — root layout donde se monta el Header
- `app/page.tsx` — tiene nav duplicado a eliminar
- `app/protected/layout.tsx` — tiene nav duplicado a eliminar
- `components/theme-switcher.tsx` — client component con dropdown + next-themes
- `lib/supabase/server.ts` — server client (para Header)
- `lib/supabase/client.ts` — browser client (para signOut)

## Linear

- Issue: PKO-71 (ya creada, marcar como "Backlog" al revertir)
