---
name: Software Fundamentals
description: Six engineering fundamentals at the same level of importance as DRY/KISS/YAGNI. Reach shared design concept before coding, ubiquitous language, deep modules, interface is the test surface, small deliberate steps, AI verbosity is a defect.
domain: global
tech: [global]
status: active
---

# Software Fundamentals

Six fundamentals from Brooks, Evans, Ousterhout, Thomas/Hunt, Beck, and Pocock. NOT optional, NOT advanced, NOT "nice to have". Same level as DRY, KISS, YAGNI. Every reviewer (code, architecture, full-review), every loop (tdd, ai-build-loop, full-review-loop), and every builder agent must respect them.

These fundamentals matter MORE in the AI era: AI propagates patterns at 100x. A shallow module written today becomes 10 shallow modules tomorrow.

## 1. Reach a shared design concept BEFORE coding

> "No-one knows exactly what they want." -- Thomas and Hunt
> "The Design Concept" -- Frederick P. Brooks, *The Design of Design*

The single most expensive failure mode is to skip alignment and start coding. The cost of code written against the wrong design concept is amortized over every future modification.

**Operationalized:**
- Vague request, no spec? Run `/grill-me` (interview one question at a time).
- Touches business domain? Run `/grill-me --with-docs` (live CONTEXT.md updates inline).
- Plan exists but never grilled? Run `/plan-refine-self-review` or `/plan-review-loop`.
- Builder skill is about to write code with no design concept? STOP and route to `/grill-me`.

**Anti-pattern:** "Let me just start and we'll iterate." That iteration is rework, not iteration.

## 2. Ubiquitous Language

> "With a ubiquitous language, conversations among developers and expressions of the code are all derived from the same domain model." -- Eric Evans, *Domain-Driven Design*

Domain terminology drift is the silent killer of AI-navigable codebases. The agent reads `customer` in one file, `client` in another, `user` in a third, and assumes they are different concepts. They were not. Fix at write time, not at debug time.

**Operationalized:**
- `CONTEXT.md` (root) is the SSoT for domain terms. Read it before writing code.
- Standard format: `agent-os/standards/global/context-md-format.md` (Glossary, _Avoid_, Relationships, Flagged ambiguities).
- Reviewers MUST flag terminology drift (code introduces terms not in CONTEXT.md).
- Builder agents MUST use CONTEXT.md terms in variable names, function names, comments.

**Architecture vocabulary** is also ubiquitous: module, interface, depth, seam, adapter, leverage, locality. Standard: `agent-os/standards/global/architecture-vocabulary.md`. Never use overloaded terms (component, service, API, boundary) when discussing architecture.

## 3. Deep modules over shallow modules

> "The best modules are deep. They allow a lot of functionality to be accessed through a simple interface." -- John Ousterhout, *A Philosophy of Software Design*

**What "complexity" means here (the enemy the deep module fights):** "Complexity is anything related to the structure of a software system that makes it hard to understand AND modify the system." -- John Ousterhout. Two operative consequences: (1) it is about the STRUCTURE, not line count (a short clever function can be more complex than a long boring one); (2) the test is "understand AND modify" by the NEXT reader (junior, no-coder, or AI), not whether it works today. This is the WHY behind the 7 binary proxies below and behind the Code-as-Context-for-the-future review bar. (Popularized for the AI era by Matt Pocock; original source is Ousterhout.)

| Deep module | Shallow module |
|------------|----------------|
| Lots of functionality | Not much functionality |
| Simple interface | Complex interface |
| Hides complexity | Surfaces complexity |

### Clarity Triad (the one principle, three payoffs)

> **Clarity Triad.** Un modulo profundo (Ousterhout, *A Philosophy of Software Design*: interfaz simple, implementacion rica) produce TRES beneficios a la vez, que son consecuencia del mismo principio, no tres principios distintos: (1) es facil de cambiar porque la complejidad esta encapsulada; (2) un junior dev o no-coder entiende la interfaz sin leer la implementacion; (3) una IA que lee el codigo como contexto genera codigo correcto por analogia. La complejidad (todo lo que hace un sistema dificil de entender y modificar) es el enemigo comun de los tres. Si algo es confuso para un humano nuevo al codigo, es un defecto, no un gusto.

The three payoffs are not three goals to trade off; they are one property (complexity encapsulated behind a simple interface) seen from three angles: the maintainer, the newcomer human (junior dev or no-coder), and the AI reader. Anchored in Ousterhout (*A Philosophy of Software Design*) and Pocock ("design the interface, delegate the implementation", AI Engineer Europe 2026).

**Clarity proxies (binary pass/fail, NOT a fuzzy "is it clear?" judgment):**
1. **Profundidad de modulo:** interfaz simple sobre implementacion rica (deep) vs muchos modulos chicos con interfaces complejas (shallow). Shallow con 1 solo caller = candidato a deletion test.
2. **Indirreccion <= 3:** numero de saltos de archivo para entender un flujo de punta a punta. > 3 = senal de complejidad (medido objetivamente con `dependency-cruiser`, no a ojo). [esto es "lo de los 3 levels"]
3. **Gray-box test:** se puede usar el modulo entendiendo solo su proposito desde la interfaz, sin abrir la implementacion? (Pocock: "design the interface, delegate the implementation").
4. **Ubiquitous language:** los nombres (funcion, prop, columna, hook) dicen el dominio sin traduccion mental, y coinciden con CONTEXT.md.
5. **Easy-to-test = easy-to-understand:** si testear la interfaz requiere 4+ mocks o setup complejo, la interfaz esta mal disenada (senal de complejidad oculta).
6. **WHY presente, WHAT ausente:** los comentarios explican el por que no-obvio; el que lo dicen los nombres. Ej. positivo: el checklist de fork en `packages/hooks/src/queries/notification-flags.ts:9-17`.
7. **Patron canonico unico:** un solo "como correcto" por concern (response envelope, entity-hook SSoT, backend-layer). Dos formas distintas para lo mismo confunde sobre cual es la correcta.

A clarity finding cites the violated proxy by number, never a subjective judgment. Severity ladder (reuses polish-template Tiers): Tier 1 = proxy violated with a no-behavior-change fix (extract, rename, comment the WHY); Tier 2 = shallow->deep module refactor with a real trade-off; Tier 3 = interface/architecture change requiring human decision (handoff to `/improve-codebase-architecture`, which requires a grill).

**Two more Ousterhout principles (same chapter, apply at design time):**
- **Define errors out of existence.** The best way to handle an error is to design the interface so the error cannot occur. Prefer an API where the bad state is unrepresentable over one that throws and forces every caller to handle it. Example: `unset` that is a no-op on a missing key beats `delete` that throws (the caller no longer special-cases "not found"). Fewer exception paths = simpler callers. Reviewer signal: an error every caller must catch is a candidate to design away, not to document.
- **Pull complexity downward.** When complexity is unavoidable, it is better for the MODULE (one author, once) to absorb it than for every CALLER (many authors, forever) to deal with it. A slightly more complex implementation that gives a simpler interface is the right trade (this is deep modules from the cost angle). Reviewer signal: a module that pushes config flags, edge-case handling, or ordering rules onto its callers should absorb them instead.

**Two genuinely new ones (not yet covered elsewhere in this standard):**
- **Information hiding (and its inverse, leakage).** A deep module hides a design decision (a data format, an algorithm, a dependency) behind its interface so callers neither know nor depend on it. LEAKAGE is the defect: the same knowledge appears in 2+ modules (e.g. a file format parsed in the reader AND assumed in the writer), so a change touches all of them. Reviewer signal: a design decision that shows up in more than one place, or a "temporal decomposition" (modules split by execution order rather than by knowledge) is leakage; hide it in one module.
- **General-purpose modules are deeper.** Prefer a slightly general interface ("somewhat general-purpose") over one hard-shaped to today's single caller. A `delete(range)` text op beats `deleteSelection()` because it serves future callers without growing the interface. NOT a license to over-build (YAGNI still governs): the test is "does the general form have a SIMPLER interface AND cover today's need?" If yes, it is deeper; if it adds knobs nobody uses, it is speculation.

**APoSD principle map (the rest of Ousterhout's book, and where each already lives here):** complexity definition (F3 top); deep modules (F3 core); pull-complexity-downward + define-errors-out-of-existence (above); information-hiding + general-purpose (above); design-it-twice (Operationalized below + `/improve-codebase-architecture`); comments explain WHY not WHAT (F6 + proxy 6); choosing names (F2 ubiquitous language + proxy 4); consistency (proxy 7 single canonical pattern); obvious code (Clarity Triad junior test + proxy 3 gray-box); different-layer-different-abstraction + pass-through shallowness (deletion test below). One deliberate divergence with a caveat: Ousterhout's "comments as a design tool / write comments first" is NOT adopted as a comment-writing practice (F6 wins: comments default to NONE, only non-obvious WHY, because AI comment verbosity is a bigger real cost here than the comment-first ritual). BUT its actual core survives, just under a different name: the test "can I describe this interface in one short, clean line without opening the implementation?" IS proxy 3 (gray-box) + proxy 5 (easy-to-test). So we keep Ousterhout's design insight (a fuzzy-to-describe interface is a design smell, redesign it) and drop only the ritual of writing the comment. If a future need surfaces a principle this map marks as covered but that proves thin in practice, deepen it then (with the concrete example), do not pre-expand.

**Operationalized:**
- Active deepening: `/improve-codebase-architecture` (deletion test + grilling + Design It Twice).
- Deletion test before any refactor: imagine deleting the module. If complexity DISAPPEARS, the module is pass-through (delete or merge). If complexity REAPPEARS in N callers, the module has leverage (deepen).
- "One adapter = hypothetical seam. Two adapters = real seam." Never introduce a port for a single adapter.
- **Seam = decision reversibility.** A seam at a contested decision point (2 REAL options, e.g. two email-test transports) makes the choice reversible: swapping is changing one flag/adapter in one place, not a commitment spread across the code. This is the positive reason to place a seam, complementing the rule above. Sometimes it pairs with a stub behind the seam while the real adapter arrives, but only when the second adapter is real/near, never speculative. Detail: `architecture-vocabulary.md`.
- Reviewers (architecture-reviewer especially) flag shallow modules as `should-fix` and recommend `/improve-codebase-architecture`.

**Anti-pattern:** wrapper functions that add nothing. A function that just calls another function with no transformation, validation, or error handling is not a module; it is indirection without benefit.

## 4. Interface IS the test surface

> "Good codebases are easy to test." -- Pocock, AI Engineer Europe 2026

Tests written against internals are fragile. Tests written against the interface survive refactors. If a module is hard to test, the interface is wrong; do not write a fragile test, fix the interface.

**Operationalized:**
- TDD (`/tdd`): Red-Green-Refactor against the interface. Vertical slices, never horizontal (per layer).
- Test review: every test exercises the public contract, not the implementation detail.
- "How big a unit?" "What to mock?" "What behaviors to test?" answered by the interface, not by file boundaries.
- If a test requires mocking 5 dependencies, the module is shallow. Deepen the module before writing more tests.
- **Test seam (Feathers), when deepening is not the answer.** "Hard to test, fix the interface" has two exits, not one. (a) The hardness comes from internal tangle: deepen the module (the default above). (b) The hardness comes from one genuinely external collaborator (clock, network, DB, payment provider, randomness): you cannot deepen that away, so introduce a *test seam*, a single injection point where a test can substitute a double without editing the code in-place. Concretely: take the collaborator as a parameter with the production implementation as the default (`function charge(amount, gateway = stripeGateway)`), so callers are unaffected and the test passes a fake. A seam is a deliberate design affordance, not a mock-everything escape hatch: one per real external dependency, never one per internal call. Distinguish from "seam = reversibility" (F3 / architecture-vocabulary): same Feathers root (alter behavior without editing in-place), different purpose (testability here, decision-reversibility there). If a module has NO seam and can only be tested by reaching into internals, that is a should-fix design defect, not a reason to write a fragile test.

## 5. Small deliberate steps. Rate of feedback = speed limit.

> "Always take small, deliberate steps. The rate of feedback is your speed limit. Never take on a task that is too big." -- Thomas and Hunt

The constraint is not how fast the AI writes code; it is how fast you (or CI, or the reviewer, or the user) can verify it. A 500-line PR with no feedback is not progress; it is a wager.

**Operationalized:**
- One commit per plan task (per file, not per feature). See `commit-convention` rules.
- Phases in plans are atomic: 2-8 tasks, each independently verifiable. ID schema: `{phase}{LETTER}`, subtasks `1A.1`.
- Smoke checkpoints between phases: every plan phase declares `phase_metadata.smoke_checkpoint` + `review_tier`. Without these, `/audit-plan` rejects the plan.
- Loops have iteration budgets and exit conditions (`--max N`, oscillation/no-progress detection).
- Self-validate visual changes BEFORE claiming done (screenshot + Read multimodally).

**Anti-pattern:** "I will commit after the whole feature works." If the feature is 12 tasks, that is 12 tasks of unverified state.

## 6. AI verbosity is a defect

> Failure Mode #2: "The AI is way too verbose." -- Pocock, AI Engineer Europe 2026

Verbosity is not politeness; it is noise that buries decisions. Every extra word costs tokens, attention, and trust. Terse + correct beats verbose + correct.

**Operationalized:**
- For ultra-compressed responses, the user can request "caveman mode" or similar terse-mode (drop articles, fillers, pleasantries). Skill not yet installed in this ecosystem.
- `~/.claude/docs/writing-voice-guide.md` is SSoT for Claude's voice.
- No em dashes (-- or --). No "I hope this helps". No "Sure! I would be happy to". No mid-task summaries that just restate the diff. End-of-turn summary: 1-2 sentences max.
- Comments in code: default to NONE. Only when WHY is non-obvious.
- Documentation: index over prose. CONTEXT.md is 50-100 lines, not 500.

**Anti-pattern:** "Great question! Let me think through this carefully. First, I will analyze the file structure..." -> just answer.

## Rules (how reviewers and loops apply this)

| Artifact | Check axis |
|---------|-----------|
| `code-reviewer` | Fundamental 2 (terminology drift), Fundamental 3 (shallow wrappers), Fundamental 6 (verbose comments) |
| `architecture-reviewer` | Fundamental 2 (vocab), Fundamental 3 (deletion test), Fundamental 4 (testability) |
| `full-review` skill | Run all 6 as a check axis after the existing 14 checks |
| `tdd` skill | Fundamental 4 (interface = test surface), Fundamental 5 (small steps in Red-Green-Refactor) |
| `ai-build-loop` / `ai-build-loop` | Fundamental 1 (Phase 0 = design concept gate) |
| `improve-codebase-architecture` | Fundamental 2 (architecture vocab), Fundamental 3 (deep modules, primary), Fundamental 4 (test surface) |
| `plan-review-loop` / `audit-plan` | Fundamental 5 (small steps, smoke checkpoints, atomic phases) |
| Builder agents | All 6 at write time |

## Platform adaptations

| Fundamental | Web (TS/React) | Xano | n8n | Bubble | Flutter/RN |
|---|---|---|---|---|---|
| F1 Shared design before coding | apply | apply | apply | apply | apply |
| F2 Ubiquitous language | apply (CONTEXT.md) | apply (data types, function names) | apply (node names) | apply (data types) | apply |
| F3 Deep modules | apply | apply (functions) | partial (subworkflows) | partial (reusables) | apply (widgets) |
| F4 Interface = test surface | apply | apply (endpoint as interface) | partial | n/a | apply |
| F5 Small deliberate steps | apply (commit per task) | apply | apply | apply | apply |
| F6 AI verbosity is defect | apply | apply (function descriptions) | apply (sticky notes) | apply (workflow notes) | apply |

**Vocab adaptation per platform** (use these when the reviewer flags F2/F3/F4):
- Xano: "function" = module, "endpoint" = interface, "background task" = async module.
- n8n: "subworkflow" = module, "webhook trigger" = interface, "code node" = inline implementation.
- Bubble: "reusable element" = module, "API workflow" = endpoint, "data type" = domain entity.
- Flutter/RN: "widget" = module, "props" = interface, "state hook" = encapsulated implementation.

Sister standard: `agent-os/standards/global/dev-principles.md` (DRY/KISS/YAGNI/composition/guard clauses). The two axes are complementary; see "No-overlap table" in dev-principles.md.

## When NOT to apply

These fundamentals are universal: they apply to every feature, every commit, every review. There is no skip flag.

The only valid exceptions are exploratory throwaway code clearly labeled as such (spike branches, scratch files in `.scratch/`, prompts to demonstrate a concept that will not ship). Even then, fundamentals 1 (design concept) and 6 (verbosity) still apply to the conversation, only fundamentals 2-5 relax for code that will be deleted.

If a builder agent or skill claims "this is too small to follow these", that is a signal the work is being underestimated, not that the fundamentals do not apply.

## Cross-references

- `agent-os/standards/global/architecture-vocabulary.md` (Fundamental 2 vocab subset)
- `agent-os/standards/global/context-md-format.md` (Fundamental 2 SSoT format)
- `~/.claude/docs/writing-voice-guide.md` (Fundamental 6 voice SSoT)
- `~/.claude/docs/pocock-skills-batch.md` (skill batch detail)
- `~/.claude/skills/improve-codebase-architecture/` (Fundamental 3 active workflow)
- `~/.claude/skills/grill-me/` (Fundamental 1 active workflow)
- `~/.claude/skills/tdd/` (Fundamentals 4 + 5 active workflow)

See also: `agent-os/standards/global/architecture-vocabulary.md`, `agent-os/standards/global/context-md-format.md`, `agent-os/standards/global/ai-loop-safety-patterns.md`.

## Sources

- Frederick P. Brooks, *The Design of Design* (Tip #1, design concept)
- Eric Evans, *Domain-Driven Design* (Fundamental 2, ubiquitous language)
- John Ousterhout, *A Philosophy of Software Design* (Fundamental 3, deep modules)
- Michael Feathers, *Working Effectively with Legacy Code* (seam, adapter)
- David Thomas and Andrew Hunt, *The Pragmatic Programmer* (Fundamental 5, small steps)
- Kent Beck, *Extreme Programming Explained* ("invest in the design of the system every day")
- Matt Pocock, "It Ain't Broke: Why Software Fundamentals Matter More Than Ever", AI Engineer Europe 2026
