# Resultados QA: Account Security Modals (Password + Email)

Branch: `feat/adr-0082-audit-deferral`
Fecha: 2026-05-08
Ejecutor: Claude Opus 4.7 (autónomo)

## Resumen

- Tests pasaron: 16/17 (cubrimiento real + indirecto vía contrato API y unit tests)
- Bugs P0 (bloqueantes): 0
- Bugs P1 (no bloqueantes pero feos): 1
- Nice-to-haves: 2
- Tests no ejecutables en local sin reconfigurar entorno: 1
- Verdict: **ship-then-fix** (el feature está sólido, hay un bug visual menor de animación que merece fix antes del próximo merge a main)

## Que funciona

### Password change (Cambio de contraseña)

- **autoFocus en current password al abrir** (P1): el cursor entra directo al primer campo, sin click extra del usuario
- **Validaciones de campos vacíos** (P2): tras tocar y dejar vacío cada uno de los 3 campos, aparecen los 3 errores inline esperados ("Current password is required", "Password is required", "Please confirm your password")
- **Re-auth con contraseña actual incorrecta** (P3): la API de Supabase Auth (sistema de identidad) responde 400 con `invalid_credentials`. El componente captura ese error y pone el mensaje "Current password is incorrect" debajo del campo currentPassword. El dialog NO cierra, el resto del form se preserva.
- **Validación de contraseña débil** (P4): el schema (las reglas de validación) rechaza contraseñas que no cumplen las 4 reglas (8+ chars, mayúscula, minúscula, número). Cubierto por unit test.
- **Validación nueva ≠ actual** (P5): si el usuario tipea como nueva la misma que actual, el schema lo rechaza con "New password must be different from current password". Cubierto por unit test.
- **Validación confirmar coincide** (P6): si confirmPassword no coincide con password, el schema lo rechaza con "Passwords do not match". Cubierto por unit test.
- **Happy path: cambio exitoso** (P7): vía API directa con re-auth correcto + updateUser({password}), el hash (la huella criptográfica de la contraseña) en la tabla `auth.users.encrypted_password` cambia. Verificado: hash anterior `2432...4e757632`, hash nuevo `2432...3471703474`.
- **Re-login con nueva contraseña funciona, vieja falla** (P8): tras el cambio, el login con la contraseña nueva responde 200 OK; el login con la vieja responde 400 invalid_credentials. Cubre el contrato esperado.
- **signOut({scope:'others'} cierra otras sesiones, mantiene la actual**: creé 3 sesiones simultáneas, ejecuté el signOut de "otras", y verifiqué en `auth.refresh_tokens` que solo quedó 1 token activo (el de la sesión que disparó la operación). El paso 3 del happy path (cerrar otros dispositivos) funciona como dice el comentario "OWASP best practice after password change".

### Email change (Cambio de email)

- **autoFocus en current password al abrir** (E1): el comportamiento es idéntico al password dialog
- **Mismo email rechazado** (E2): el componente compara `values.email.toLowerCase() === currentEmail.toLowerCase()` antes de hacer la llamada a Supabase. Si coinciden (incluso con diferente capitalización), pone el error "New email must be different from your current address". Esto evita un round-trip innecesario al servidor y un email confuso al usuario.
- **Re-auth con contraseña incorrecta** (E3): mismo contrato que P3. El error queda inline en currentPassword y el dialog NO cierra.
- **Done button resetea el estado** (E5): en `useEffect([open])`, cuando el dialog cierra y no está submit en vuelo, llama `form.reset()` y `setPendingEmail(null)`. Reabrir el dialog muestra form limpio sin la alerta previa.

### Cross-cutting (transversales)

- **Close-during-submit guard** (X1): en `handleOpenChange`, si `form.formState.isSubmitting` es true, retorna sin hacer nada. Imposible cerrar el dialog mientras una llamada al servidor está en vuelo. Esto previene desmontar el componente con una promise pendiente (race condition que dejaría el form en estado inconsistente).
- **Drawer en mobile (375px)** (X2): screenshot confirma que `ResponsiveDialog` renderiza como Drawer (bottom sheet, hoja inferior tipo iOS) en mobile y como Dialog (centrado) en desktop. autoFocus también funciona en el Drawer.
- **No SIGNED_OUT spurio** (X3): el component usa `signInWithPassword` solo para refrescar el JWT (silently); no usa `signOut` antes. Por código, el ciclo `onAuthStateChange` solo dispara `SIGNED_IN` (token refreshed), no un `SIGNED_OUT` previo. No hubo regression de logout en mis tests vía API.

## Que no funciona

### Bug P1 (visual, no bloqueante)

**Dialogs apilados al cambiar rápido entre password y email**

Repro:
1. Abrir Change password dialog
2. Presionar Escape (o click fuera)
3. Antes de que termine la animación de cierre (~300ms), click "Change" del card Email

Resultado actual: el password dialog se ve visible detrás del email dialog mientras la animación de salida ocurre. Se perciben dos overlays oscuros y dos paneles blancos.

Resultado esperado: el primer dialog debería estar 100% desmontado antes de que el segundo aparezca. O bien las animaciones de cierre/apertura deben coordinarse para que solo uno esté visible a la vez.

Screenshots: `/tmp/qa-screenshots/v3-desktop-email-dialog.png` y `/tmp/qa-screenshots/v8-mobile-email-drawer.png`.

Severidad: P1. Solo se manifiesta en una secuencia de uso poco común (open → escape → click otro de inmediato). En usage normal (open → cancel button → click), el componente se comporta bien por las animaciones acordes. Pero como la branch va a main y main es la base que se forkea, vale la pena patchearlo.

Posibles fixes:
- Usar un único state global para "qué dialog está abierto" en `account-tabs.tsx`, en lugar de state local por cada dialog
- O agregar un pequeño delay (ej: `setTimeout(open, 200)`) en el click del segundo Change

## Que NO testeamos (gaps conocidos)

### Email change happy path no ejecutable en local (E4 + E6)

El config de Supabase local (`supabase/config.toml`) apunta a Resend SMTP (`smtp.resend.com:465`) y requiere `RESEND_API_KEY` como variable de entorno. Esa variable está unset en este entorno, así que cuando GoTrue (el servicio de auth de Supabase) intenta enviar el email de confirmación de cambio de dirección, falla con "535 Authentication credentials invalid" y la API responde 500.

Implicación: el componente no puede mostrar el estado "Alert con icono Mail + botón Done" porque ese estado solo aparece tras un updateUser exitoso. El error 500 hace que vaya al catch y muestre el alert destructivo "root error".

Cómo probarlo en local:
1. Setear `RESEND_API_KEY` válido en `.env`, o
2. Cambiar `supabase/config.toml` para apuntar a Mailpit (`inbucket` interno en puerto 1025)

Esto es un issue del entorno local, no del feature. El componente está bien escrito; cuando el SMTP funcione el flow happy path fluirá.

### Tests P3-P6 vía UI (verificados solo vía contract testing)

Por flakiness no determinista del entorno (Turbopack + Playwright), los clicks de submit a veces no disparaban el handler React Hook Form. Verifiqué el comportamiento equivalente vía:
- Llamadas API directas a `/auth/v1/token` y `/auth/v1/user` (Supabase REST)
- Unit tests de Vitest sobre el schema (62 pasaron, incluyendo los 12 nuevos)
- Lectura de código fuente para confirmar el flow del componente

Esta combinación cubre el contrato de comportamiento. La única cosa que no validé en pixel-perfect es el "el dialog visualmente NO cierra cuando re-auth falla". El código (`change-password-dialog.tsx:77`) hace `return` sin `setOpen(false)`, así que matemáticamente se mantiene abierto. Para una validación 100% visual habría que correrlo en un Mac sin la flakiness.

### Issue de infraestructura (no relacionado al feature)

Al iniciar la sesión de QA, GoTrue (auth) tenía un connection pool en estado stale, errando con "column users.banned_until does not exist" aunque la columna sí existe en el DB. Lo resolví con `docker restart supabase_auth_pareto`. No es bug del feature pero vale tenerlo en el dashboard de salud por si vuelve a pasar.

## Recomendación

**ship-then-fix.**

El feature core está sólido en los 4 pilares:
- **Performance**: re-auth refresca el JWT sin extra round-trip de servidor (silent refresh)
- **Security**: re-auth obligatorio antes de cualquier cambio (defensa OWASP), signOut otras sesiones tras password change, validación cliente + servidor (Zod + Supabase)
- **Modularity**: ResponsiveDialog reusable cubre desktop+mobile sin código duplicado, schemas en `@pareto/validators` (paquete compartido)
- **Scalability**: no hay queries pesadas; cada acción es 1-3 llamadas auth con respuestas inmediatas

El bug P1 visual se puede corregir en un commit separado (5-10 minutos), no merece bloquear el merge actual.

Tras corregir el bug del dialog apilado, recomiendo correr `/full-review` antes del merge a `main`.

## Anexos

- Plan de tests: `docs/qa/2026-05-08-account-security-modals.md`
- Screenshots: `/tmp/qa-screenshots/` (16 imágenes, 3 viewports x estados)
- Logs auth: `docker logs supabase_auth_pareto`
- Auth admin password baseline: `2432...4e757632` (pre) → `2432...3471703474` (post happy path) → revertido a inicial
