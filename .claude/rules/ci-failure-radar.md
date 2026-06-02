# CI Failure Radar

Radar pasivo de fallos de GitHub Actions. Cuando hay un run failed reciente, surfacea UN diagnóstico ya masticado (workflow + job + línea de error + recomendación accionable). NO dispara `/debug` ni nada automático: solo diagnostica y recomienda. El usuario decide.

## Trigger

Fires cuando ANY de estas señales aparece Y el directorio actual es un repo git con GitHub Actions (`.github/workflows/*.yml` existe):

1. Inicio de sesión (primera tarea sustantiva) en un repo con workflows.
2. El usuario menciona: `CI`, `GitHub Actions`, `run failed`, `falló el CI`, `el workflow`, `Actions`, `PR check`, `está en rojo`, `chequeo falló`.
3. Justo DESPUÉS de un `git push` a una rama que dispara CI (push a `dev`, `main`, o una `feat/*` con PR abierto).

## Procedimiento (rápido, read-only)

Corré, en orden, parando apenas tengas el diagnóstico:

```bash
# 1. ¿Hay un run failed reciente en la rama actual (o dev)?
gh run list --limit 6 --json databaseId,name,status,conclusion,headBranch,workflowName

# 2. Si hay conclusion=failure, identificá los jobs que fallaron:
gh run view <databaseId> --json status,conclusion,jobs \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print('global:', d['conclusion']); [print(' -', j['name'], j['conclusion']) for j in d.get('jobs', [])]"

# 3. Extraé la línea de error real (filtrá el ruido de stderr/logs esperados):
gh run view <databaseId> --log-failed 2>&1 \
  | grep -iE "fail|error|✗|✘|assert|expected|exit code|refused|timed out|unset|Invalid" \
  | grep -viE "continue-on-error" \
  | head -30
```

Distinguí siempre **run global verde con job non-blocking en rojo** (`continue-on-error: true`) de un **fallo que sí bloquea**. Un job non-blocking en rojo NO es un fallo del run; decilo explícito.

## Output (UN bloque, nice-to-have)

```
[ci-radar: nice-to-have] Run failed en {workflow} / {job} (rama {branch}, hace {tiempo}).
Error: {línea de error extraída del log}
Causa probable: {1 línea, si es deducible del log}
Recomendación: {fix trivial inline | necesita /debug | es un job non-blocking, no bloquea merge}

(quiero verlo / arreglalo inline / corré /debug / skip / skip-session)
```

Si el run global pasó pero un job non-blocking falló, enmarcalo así: "el CI pasa; el job {X} es non-blocking y está en rojo por {causa}".

## Recomendación: inline vs /debug

| Señal en el log | Recomendación |
|---|---|
| Assertion de 1 test, drift test-vs-código, typo, lint, mensaje cambiado | fix trivial inline |
| Env var/secret unset, config de workflow, step faltante | fix inline en el workflow |
| Job non-blocking (`continue-on-error`) en rojo | señalar que no bloquea; fix opcional |
| Fallo en `main`, o causa no evidente del log, o el mismo job falla 2+ veces seguidas | sugerir `/debug` |

## Skip when

- El directorio no es un repo git, o no tiene `.github/workflows/`.
- `gh` no está instalado o no hay auth (`gh auth status` falla): notar la limitación una vez y seguir.
- Ya se surfaceó ESE run en esta sesión (anti-spam: max 1 bloque por run por sesión).
- El run más reciente tiene `conclusion=success` (no hay nada que reportar).
- El usuario dijo `skip` (este run) o `skip-session` (toda la sesión).
- Tarea read-only pura no relacionada (research, explicación) donde el estado del CI es irrelevante.

## Anti-spam

- Max 1 bloque `[ci-radar]` por run por sesión.
- `skip-session` suprime el radar por el resto de la sesión.
- NUNCA dispara `/debug` ni un fix solo: siempre pregunta primero. El radar es diagnóstico, no acción.
- Severidad siempre `nice-to-have`: jamás bloquea trabajo.

## Por qué existe esta regla

Sin un radar activo, los runs failed quedan invisibles hasta que el usuario abre GitHub a mano. El sesgo de Claude es seguir con la tarea pedida e ignorar el estado del CI. Esta regla convierte ese estado en un diagnóstico proactivo en el momento de mayor relevancia (inicio de sesión, mención de CI, post-push), sin el costo ni el ruido de un auto-debug en cada fallo: la mayoría de los fallos de CI son triviales y se diagnostican leyendo una línea del log.

Empezó como radar de proyecto (pareto) el 2026-06-02 tras dos fallos consecutivos (drift test + secret de hook sin setear en CI). Si demuestra valor, se evalúa promoverlo a `~/.claude/rules/` (global) o sumarle un nivel gated de auto-debug.

## Cross-references

- Evidencia antes de afirmar (no decir "el CI pasa" sin correr `gh run view`): `~/.claude/rules/verification-before-claims.md`
- Sibling radars (mismo patrón, distinto momento): `~/.claude/rules/auto-health.md`, `~/.claude/rules/improvement-opportunity-radar.md`
- Skill de investigación profunda cuando se recomienda escalar: `/debug`
