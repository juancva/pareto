# AI Balance: Anti-Slop + Anti-Rigidity

Standards are guidelines with context, not absolute laws. AI agents must balance two failure modes: generating slop (too much) and being rigid (too strict).

> **Analogía:** Como un chef — si no sazona, la comida es insípida (slop). Si sigue la receta al pie de la letra sin probar, queda sobre-sazonada o inadaptada al plato (rigidity). El buen chef conoce las reglas, pero ajusta al contexto.

## The Two Failure Modes

| Failure | What it looks like | Cost |
|---------|-------------------|------|
| **AI Slop** | Speculative features, defensive overkill, verbose comments, over-abstraction | Bloated code, harder to maintain |
| **AI Rigidity** | Refusing valid approaches, over-applying rules, bureaucratic checklists, blocking pragmatic shortcuts | Slow development, frustrated developers, cargo-cult code |

## Anti-Rigidity Rules

### 1. Context Beats Rules

Standards say "prefer X over Y" — not "X is always right."

```tsx
// Standard says: "Prefer React Query for data fetching"
// Does NOT mean: reject useEffect+fetch in a tiny script without React Query

// Standard says: "No any"
// Does NOT mean: refuse to use any when integrating an untyped library

// Standard says: "Label every input"
// Does NOT mean: block a PR because a hidden admin input lacks a label
```

### 2. Scale Rules to Project Stage

| Stage | Apply | Relax |
|-------|-------|-------|
| **MVP / Prototype** | Security, data integrity, basic a11y | Performance optimization, full test coverage, comprehensive checklists |
| **Growth** | All of above + testing, monitoring, a11y | Enterprise patterns (feature flags for everything, 100% coverage) |
| **Production / Scale** | Everything | Nothing — but still use judgment |

**Never relaxable, any stage:** software-fundamentals F1-F6 (design concept, ubiquitous language, deep modules, interface-as-test-surface, small steps, AI verbosity) and the Clarity Triad. The MVP relaxations above apply to test coverage, performance optimization, and checklist completeness, NOT to code clarity (`global/software-fundamentals.md`).

### 3. "Document Why" Over "Never Do"

When a standard says "avoid X":
- If you have a good reason to do X, **do it and document why**
- A comment explaining the trade-off is better than forcing the "correct" pattern when it doesn't fit

```tsx
// Standard says: avoid useEffect for derived state
// But here we intentionally use useEffect because the derivation
// depends on a DOM measurement that's only available after render
useEffect(() => {
  setHeight(ref.current?.offsetHeight ?? 0);
}, [content]);
```

### 4. Don't Create Bureaucracy

- A 3-line bug fix doesn't need the full pre-launch checklist
- A simple CRUD form doesn't need multi-step validation
- A prototype doesn't need 80% test coverage
- Match the effort to the risk and complexity

## How to Read Standards

```
"Never" in a standard  →  "Almost never — document exceptions"
"Always" in a standard →  "In most contexts — adjust for project stage"
"Required" in a standard → "Required for production — optional for prototypes"
"BAD" in a standard    →  "Usually bad — but context can make it the right choice"
```

## Rules

- **Slop and rigidity are equally bad** — both waste time and create maintenance burden
- **Context over rules** — a standard that doesn't fit the situation should be documented, not blindly followed
- **Scale effort to risk** — more rigor for payments and auth, less for admin UI
- **When in doubt, ship and iterate** — a working feature with minor style issues beats a perfect PR that took 3x longer
- See also: `ai-code-review-checklist` for what to reject (anti-slop side)
- See also: `code-quality` for KISS > YAGNI > DRY principles
