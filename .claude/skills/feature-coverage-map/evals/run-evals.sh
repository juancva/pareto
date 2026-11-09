#!/usr/bin/env bash
# Deterministic output evals for feature-coverage-map (O1-O5 in evals.json).
# No LLM, no API budget: real assertions on the scripts. Run from the project root.
# Exit 0 = all pass. Prints PASS/FAIL per case + a final tally.
set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"   # project root (4 up from evals/)
SK="$ROOT/.claude/skills/feature-coverage-map/scripts"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$ROOT"

pass=0; fail=0
ok()   { echo "PASS $1"; pass=$((pass+1)); }
no()   { echo "FAIL $1 -- $2"; fail=$((fail+1)); }

# O1: extract
python3 "$SK/extract-flows.py" \
  --matrix docs/architecture/technical-inventory/test-coverage-matrix.md \
  --snapshot docs/product/app-snapshot.md \
  --context GLOSSARY.md --out "$TMP/model.json" 2>/dev/null
n=$(python3 -c "import json;m=json.load(open('$TMP/model.json'));print(len(m['flows']))" 2>/dev/null)
groups=$(python3 -c "import json;m=json.load(open('$TMP/model.json'));print(len(m['routes']))" 2>/dev/null)
if [ "$n" = "31" ] && [ "$groups" -ge 1 ] 2>/dev/null; then ok "O1 extract ($n flows, $groups route groups)"; else no "O1 extract" "got $n flows, $groups groups"; fi

# O2: render
python3 "$SK/render-dashboard.py" --model "$TMP/model.json" --out "$TMP/out.html" 2>/dev/null
python3 - "$TMP/out.html" "$n" <<'PY'
import sys
h=open(sys.argv[1],encoding='utf-8').read(); n=int(sys.argv[2])
checks={
  'flow entries': h.count('"n":')>=n,
  'fcm-manifest block': 'id="fcm-manifest"' in h,
  'no raw </script> in data': h.count('</script>')<=4,  # only the real closing tags
  'no em/en dash': ('—' not in h and '–' not in h),
}
import json; print(json.dumps(checks))
PY
o2=$(python3 - "$TMP/out.html" "$n" <<'PY'
import sys
h=open(sys.argv[1],encoding='utf-8').read(); n=int(sys.argv[2])
ok = (h.count('"n":')>=n and 'id="fcm-manifest"' in h and '—' not in h and '–' not in h)
print("OK" if ok else "BAD")
PY
)
[ "$o2" = "OK" ] && ok "O2 render (complete, manifest present, no em-dash)" || no "O2 render" "$o2"

# O3: freshness FRESH
out=$(python3 "$SK/check-freshness.py" --html "$TMP/out.html" 2>&1); rc=$?
if [ $rc -eq 0 ] && echo "$out" | grep -q FRESH; then ok "O3 freshness FRESH (exit 0)"; else no "O3 freshness" "rc=$rc out=$out"; fi

# O4: freshness STALE on tampered manifest
python3 - "$TMP/out.html" "$TMP/stale.html" <<'PY'
import re,sys
h=open(sys.argv[1],encoding='utf-8').read()
h=re.sub(r'("GLOSSARY.md": ")[0-9a-f]{32}(")', r'\1deadbeefdeadbeefdeadbeefdeadbeef\2', h)
open(sys.argv[2],'w',encoding='utf-8').write(h)
PY
out=$(python3 "$SK/check-freshness.py" --html "$TMP/stale.html" 2>&1); rc=$?
if [ $rc -eq 1 ] && echo "$out" | grep -q "STALE"; then ok "O4 freshness STALE (exit 1, lists changed)"; else no "O4 freshness STALE" "rc=$rc out=$out"; fi

# O5: </script> breakout escaped
python3 - "$TMP/model.json" "$TMP/xss-model.json" <<'PY'
import json,sys
m=json.load(open(sys.argv[1]))
m['flows'][0]['d']='x </script><img src=y onerror=alert(1)>'
json.dump(m,open(sys.argv[2],'w'),ensure_ascii=False)
PY
python3 "$SK/render-dashboard.py" --model "$TMP/xss-model.json" --out "$TMP/xss.html" 2>/dev/null
if ! grep -q '</script><img' "$TMP/xss.html" && grep -q 'u003c/script>' "$TMP/xss.html"; then ok "O5 </script> breakout escaped"; else no "O5 breakout" "raw breakout present or not escaped"; fi

echo "----"
echo "RESULT: $pass passed, $fail failed (of $((pass+fail)))"
[ $fail -eq 0 ]
