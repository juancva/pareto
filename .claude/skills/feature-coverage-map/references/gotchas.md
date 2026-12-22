# Gotchas: feature-coverage-map

Non-obvious traps seen while building this skill. Read before editing the scripts.

### G1: Parse tables by HEADER, never by column position

**Symptom:** the parser reads "Status" from column 4, but someone reorders the
matrix table (adds a "Last Run" column before "Status") and now it reads dates
as statuses, silently producing a dashboard of garbage.
**Why it happens:** markdown tables are edited by humans; column order drifts.
**Correct pattern:** `extract-flows.py` keys every cell by its lowercased header
(`parse_pipe_table` -> `dict(zip(header, cells))`). If you add parsing, do the
same: look up by header name, never by index.
**First seen:** 2026-06-04 (skill creation).

### G2: app-snapshot.md is ~115 KB. Never read it whole into the model

**Symptom:** reading the full file to "find the route map" floods context and
the run gets slow / truncates.
**Why it happens:** app-snapshot is the project's living memory; it grows.
**Correct pattern:** the script slices ONLY the `## Route Map` and
`### Known Bugs` sections via `section_lines`. When the SKILL caller reads
App Health for the prose `health` array, it greps/`sed`s the `### Tech Debt`
section, not the whole file.
**First seen:** 2026-06-04.

### G3: The freshness manifest hashes the SOURCE docs, not the HTML

**Symptom:** you hash the generated HTML and compare it to itself; the check is
always "fresh" and the stale-photo trap is not caught.
**Why it happens:** intuitive to hash "the thing we generated".
**Correct pattern:** `extract-flows.py` records md5 of the SOURCE files
(matrix, snapshot, GLOSSARY.md) into `source_manifest`. `render-dashboard.py`
embeds that manifest in the HTML (in the `fcm-manifest` script block, see G6).
`check-freshness.py` recomputes md5 of the SOURCES today and diffs. The HTML is
the thing being VALIDATED, the sources are the truth.
**First seen:** 2026-06-04.

### G4: TWO escaping layers, not one (script-context + DOM)

**Symptom:** a flow description or route from a doc contains `</script>`, `<!--`,
or `<`; the dashboard breaks or injects DOM. Trusting "the esc() helper handles
it" is the trap: esc() only covers ONE of the two layers.
**Why it happens:** the model is injected as `var MODEL=<json>;` inside a
`<script>`. `json.dumps` escapes quotes but NOT `</script>` or `<!--`, so a
literal `</script>` in a string closes the tag early and whatever follows lands
in the DOM. The esc() helper runs LATER (DOM-build) and never sees it.
**Correct pattern (both layers):**
1. Script-context: `render-dashboard.py` `safe_json()` replaces every `<` with
   the literal escape `\u003c` in the MODEL and manifest JSON before injection. Decodes
   back to `<` at JS/JSON parse, so no `</script>` or `<!--` can break out.
2. DOM-build: the JS `esc()` helper escapes `& < > "` for every model string
   that reaches `innerHTML`.
Python NEVER concatenates model strings into markup. Add a new DOM-bound field?
It inherits both layers automatically; do not bypass `esc()`.
**First seen:** 2026-06-04 (adversarial review caught the script-context gap;
per html-artifact-spec section I).

### G6: the freshness manifest is a script block, not an HTML comment

**Symptom:** a source path with a double-hyphen (`a--b.md`) silently breaks the
freshness check; or the check reports "all missing" when run from a subdir.
**Why it happens:** (a) HTML comments cannot contain `--`, so a manifest in a
`<!-- ... -->` terminates early on such a path; (b) manifest keys are
project-root-relative, so resolving them against the caller's cwd fails outside
the root.
**Correct pattern:** the manifest lives in
`<script id="fcm-manifest" type="application/json">` (no `--` restriction).
`check-freshness.py` reads it from there and resolves each key against the git
root walked up from the HTML's location, so the check is cwd-independent.
**First seen:** 2026-06-04 (adversarial review).

### G5: Status enum maps three doc spellings to one CSS class

**Symptom:** the matrix says `not-tested` (hyphen) but the CSS class is
`nottested` (no hyphen, because CSS/JS identifiers cannot have the literal in a
class cleanly); a raw pass-through yields an unstyled pill.
**Why it happens:** doc-friendly spelling != code-friendly identifier.
**Correct pattern:** `STATUS_MAP` in `extract-flows.py` normalizes
`tested|partial|not-tested|broken` -> `tested|partial|nottested`. The display
label (`not-tested`) is re-derived in the renderer's `ST_LABEL`. Keep the two
in sync if the enum grows.
**First seen:** 2026-06-04.
