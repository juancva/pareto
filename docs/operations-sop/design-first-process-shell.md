---
TITLE: Design-First Process Shell
AI_CONTEXT: The gate that runs BEFORE writing code on any non-trivial change. Align on a shared design concept and ubiquitous language first. Load when starting a feature, refactor, or any change touching more than one module.
TECH: [global]
---

# Design-First Process Shell

Skipping design alignment is the costliest failure mode. This runbook is the operational
gate; the principles behind it (deep modules, Clarity Triad, ubiquitous language) live in
the `standards` skill (`architecture-fundamentals`). This file is WHAT to do and in what
order, not HOW to design well.

## When the gate applies

- Any new feature or any change spanning more than one module.
- Any change to a public interface, a data model, or a state machine.
- SKIP only for trivial mechanical edits (typo, rename, dependency bump, one-line fix).

## Procedure

1. **State the design concept in one paragraph BEFORE coding.** What changes, which seam
   it lives behind, what the interface looks like. If you cannot state it crisply, the
   design is not ready; grill it (`/grill-me` or `/grill-with-docs`) until it is.
2. **Lock the ubiquitous language.** Names ARE domain terms. Check `GLOSSARY.md` (root) as
   the SSoT. No synonym drift, including architecture vocabulary (module, interface, seam,
   adapter; never overloaded synonyms). New term or contested meaning: settle it in
   `GLOSSARY.md` first.
3. **Check the source-of-truth hierarchy before deciding anything.** Code wins for reading
   existing behaviour; the `standards` / `PROJECT_STANDARDS.md` skills prescribe for new code;
   ADRs (`docs/decisions/**`) lock past decisions (never re-debate them). Divergent existing
   code is CaC-debt: flag it, do not copy it forward.
4. **Confirm the interface is the test surface.** If the design is hard to test, the
   interface is wrong: deepen it, or add ONE test seam per real external dependency. Do not
   plan a fragile test around a shallow interface.
5. **Size the steps.** One commit per task. If the change cannot be sliced into small
   deliberate steps with feedback between them, re-shape it before starting.
6. **Record the decision if it is architectural.** A locked choice becomes an ADR via
   `/record-decision`. Verbal business rules or thresholds go to `/capture-knowledge`.

## Exit criteria

Coding starts only when: the one-paragraph concept is written, the language is settled in
`GLOSSARY.md`, no hierarchy conflict is unresolved, and the work is sliced into commit-sized
tasks. Otherwise loop back to step 1.

## Cross-refs

- Principles: `standards` skill (`architecture-fundamentals`, `process-discipline`)
- Grilling tools: `/grill-me`, `/grill-with-docs`
- Domain language SSoT: `GLOSSARY.md` (root)
- Decision capture: `/record-decision`, `/capture-knowledge`
