# Dogfood Report: Admin Reset Password (/admin/users)

- Date: 2026-05-10
- Branch: feat/admin-edit-user-dialog
- Commits under test: 7eafab4 + 1f3f97d
- Admin: admin@test.com / Password123!

## Resumen ejecutivo

6 escenarios probados. 1 bug funcional CRITICO en el flujo de recuperacion (la pagina /update-password muestra "Link expired" inmediatamente porque el `?code=` PKCE no se intercambia). 1 hallazgo de seguridad menor (defensa en profundidad faltante en el path "Send reset email"). 1 detalle visual (tooltip no aparece sobre item deshabilitado). UI, audit logs y guard server-side OK.

Veredicto: **needs follow-up**.

## Tabla de escenarios

| # | Escenario | Resultado | Evidencia (screenshot) | Accion |
|---|-----------|-----------|------------------------|--------|
| 1 | Send reset email | Pasa parcial. UI envia, email llega, audit log se escribe; pero al abrir el link, /update-password muestra "Link expired" (ISSUE-001). | 01-07 | Escalado |
| 2 | Get reset link | Pasa el flujo (link generado, Copy funciona, Check icon en boton, audit log). El link sufre el mismo bug que ISSUE-001 al abrirse. | 10-11 | Escalado |
| 3 | Admin-on-admin block | Pasa. Item "Reset password" deshabilitado en gris en filas de otros admins. Guard server-side `assertCanModifyUser` cubre `generateRecoveryLinkAction`. Tooltip no aparece visualmente (ISSUE-003). | 08 | Hallazgo visual |
| 4 | Regression otp_expired | Pasa el chequeo literal. El link NO aterriza en `/#error=otp_expired`; aterriza en `/update-password?code=...`. Pero luego queda en "Link expired" (ISSUE-001). | 07 | Escalado |
| 5 | UX/Visual polish | Pasa. Orden CTA correcto (Cancel ghost / Get reset link outline / Send reset email primary). Mobile 375px responsive. | 03, 12 | OK |
| 6 | Logs (console + network) | Pasa. 0 errores en consola al abrir el modal y completar el flujo. | n/a | OK |

## Bugs encontrados (escalados, no fixeados)

### ISSUE-001 (critical): /update-password muestra "Link expired" al abrir el link de recovery

**Que pasa para el usuario:** el admin manda el email o copia el link y lo comparte. Cuando el destinatario lo abre, NO ve el formulario para escribir su nueva contrasena; ve "Link expired - Your password reset link has expired or is invalid" y un boton "Request a new reset link". El feature en la practica no permite resetear la contrasena.

**Reproduccion:**

1. Login como admin@test.com.
2. Click "..." en owner@test.com -> Reset password -> Send reset email (screenshot 03).
3. Modal cierra (toast Sonner ya desvanecio al screenshot 04).
4. Audit log entry `user.password_reset_email_sent_by_admin` para entity `...0011`.
5. Mailpit muestra el email "Reset Your Password" para owner@test.com (screenshot 05a).
6. Link extraido del email: `http://127.0.0.1:54321/auth/v1/verify?token=pkce_8014a857...&type=recovery&redirect_to=http://localhost:3000/update-password`.
7. Abrir el link en sesion limpia: aterriza correctamente en `/update-password?code=5091d24a-...` (NO en `/#error=otp_expired`, asi que la regression literal del Scenario 4 PASA).
8. Pero la pagina renderiza "Link expired" inmediatamente (screenshot 07).

**Causa raiz:**

- El flujo Supabase PKCE intercambia el `?code=` por una sesion via `exchangeCodeForSession(code)`. Ese exchange existe en `apps/web/app/(auth)/callback/route.ts` (line 18).
- El `redirectTo` configurado en `generateRecoveryLinkAction` (server-actions.ts:200) y en `useResetUserPassword` (use-admin-users.ts:113) apunta a `${SITE_URL}/update-password` directamente, saltandose el callback que hace el exchange.
- El cliente browser de Supabase (`createBrowserClient` con `flowType: "pkce"`) intenta el exchange automaticamente con `detectSessionInUrl: true`, pero requiere el `code_verifier` correspondiente, que no esta en localStorage del destinatario (fue server-side admin SDK quien genero el link).
- En `update-password-form.tsx`, `getSession()` fallback resuelve antes que el event `PASSWORD_RECOVERY` (que nunca llega), dispara `setHasSession(false)` y se renderiza "Link expired".
- Verificacion: `localStorage` de la sesion clean estaba `[]` (vacio) despues de aterrizar, confirmando que el exchange no ocurrio.

**Fix propuesto (no aplicado, escalado por ser auth):** cambiar el `redirectTo` en ambos lugares a `${SITE_URL}/callback?next=/update-password` para que el server route haga el exchange server-side.

```ts
// apps/web/lib/admin/server-actions.ts:200
options: { redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/callback?next=/update-password` }

// apps/web/lib/hooks/use-admin-users.ts:113
redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/callback?next=/update-password`
```

Verificar tambien `forgot-password-form.tsx`: si usa el mismo patron `redirectTo: /update-password`, el bug afecta tambien el flujo end-user de "Forgot password" (no solo admin). Si es asi, es un bug pre-existente que este feature hereda.

### ISSUE-002 (should-fix): defensa en profundidad faltante en path "Send reset email"

**Que pasa:** el path "Get reset link" usa Server Action con guard `assertCanModifyUser` (correcto). El path "Send reset email" usa `supabase.auth.resetPasswordForEmail(email)` directamente desde el cliente (use-admin-users.ts:112), saltandose el guard.

**Riesgo real:** bajo. `resetPasswordForEmail` es endpoint publico (cualquier visitante anonimo lo usa en /forgot-password). Pero un admin via DevTools podria disparar `logAdminAction(USER_PASSWORD_RESET_EMAIL_SENT_BY_ADMIN, anyUserId)` con userId arbitrario y manchar el audit trail. Rompe la garantia forensica del audit log.

**Fix propuesto:** mover `useResetUserPassword` detras de un Server Action que ejecute `assertCanModifyUser` antes del send y escriba el audit log server-side (no client-side). Consolida el guard y el audit en una sola fuente de verdad.

### ISSUE-003 (nice-to-have): tooltip no aparece sobre menu item deshabilitado

**Que pasa:** hover sobre "Reset password" en gris (en fila de otro admin) no muestra el tooltip "Cannot reset another admin's password". El texto SI esta en el DOM (verificado: `document.body.innerHTML.includes("Cannot reset another admin")` retorna `true`), pero Radix Tooltip no se dispara sobre elementos con `disabled` porque `pointer-events: none`.

**Fix propuesto:** envolver el menu item disabled en un `<span>`/`<div>` con `pointer-events: auto` para que el Tooltip se dispare, o renderizar el item como no-disabled con onClick que muestra un mensaje. Patron conocido en Radix.

## Bugs resueltos en esta sesion

Ninguno. Los tres hallazgos se escalaron en lugar de fixearse silenciosamente (auth flow + audit + a11y interaction requieren decision del usuario).

## Veredicto

**Needs follow-up.** El UI luce bien, audit logs OK, guard server-side OK en path link, mobile responsive OK. El bug bloqueante es que la pagina `/update-password` no procesa el `?code=` PKCE en el flujo admin-generated, asi que el destinatario nunca puede completar el reset. Hasta que ISSUE-001 se resuelva, el feature no entrega el outcome esperado.

## Notas para el follow-up

- Probar tambien el flujo publico `/forgot-password` con un usuario standard para descartar/confirmar que ISSUE-001 es pre-existente y no introducido por este branch.
- Los tests unitarios cubren el server action guard (`tests/unit/admin/admin-user-actions.test.ts`) pero NO el flujo end-to-end del link clickeado. Considerar agregar un test e2e que verifique que el link del email produce una sesion valida y permite cambiar la contrasena.
- Consolidar ISSUE-002 (Server Action wrapper para el path email) en el mismo PR del fix de ISSUE-001.

## Screenshots

| Archivo | Que muestra |
|---------|-------------|
| `screenshots/01-admin-users-list.png` | Lista de usuarios |
| `screenshots/02-row-dropdown.png` | Dropdown en standard user con 3 items |
| `screenshots/03-reset-modal-confirm.png` | Modal "Reset password" con 3 botones |
| `screenshots/04-toast-email-sent.png` | Modal cerrado tras enviar email |
| `screenshots/05a-inbucket-home.png` | Mailpit con el email de recovery |
| `screenshots/06-email-content.png` | Contenido del email |
| `screenshots/07-recovery-landing.png` | BUG: /update-password mostrando "Link expired" |
| `screenshots/08-dropdown-disabled-state.png` | Dropdown con "Reset password" deshabilitado |
| `screenshots/10-link-view.png` | Modal "Reset password link" con input + Copy |
| `screenshots/11-copy-check.png` | Boton cambia a "Copied" |
| `screenshots/12-mobile-375.png` | Vista mobile 375px |
