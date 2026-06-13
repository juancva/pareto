#!/usr/bin/env python3
"""Render the feature-coverage dashboard HTML from a completed model.json.

Deterministic: same model -> byte-identical HTML (except the GENERATED_AT
stamp). The template is the canonical catalog pattern from html-artifact-spec
(topbar+search, sidebar, stat row, gaps-first, status pills, drawer), verified
visually. Keeping it here (not redrawn by the LLM each run) is the whole point:
no drift between regenerations.

The model is injected as a JSON blob into a <script> and rendered client-side,
so all interpolation is HTML-escaped at render time by the browser via
textContent / a JS esc() helper (gotcha G4). The Python side does NOT build
markup from model strings.

model.json shape (extract-flows.py produces flows/cats/routes/stats/manifest;
the SKILL caller adds meta.intro, per-flow d/why, and health):
{
  "meta": {"title","brand","intro","project","generated_at"(set here)},
  "flows": [{"n","cat","pri","st","d"?,"why"?}],
  "cats": ["Auth", ...],
  "routes": {"Group label": [["/route","desc"], ...]},
  "stats": {"total","tested","partial","nottested","gaps","coverage_pct","bugs_known"},
  "health": [{"sev":"sf|fork|nth","label","text"}],
  "unit": {"p0","p1","p2","note"}?,   (optional)
  "source_manifest": {"path": "md5", ...}
}
"""
import argparse
import json
import sys
from datetime import datetime, timezone

TEMPLATE = r"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__</title>
<!-- GENERATED_AT: __GENERATED_AT__ -->
<!-- Source-hash manifest for the freshness check lives in the fcm-manifest script below (NOT an HTML comment: a path with a double-hyphen would terminate a comment early). -->
<!-- Regenerate with the feature-coverage-map skill. Do not hand-edit; edits are lost on next run. -->
<script id="fcm-manifest" type="application/json">__MANIFEST__</script>
<style>
:root{
  --background:#ffffff;--foreground:#09090b;--card:#ffffff;--muted:#f4f4f5;--muted-foreground:#71717a;
  --primary:#18181b;--border:#e4e4e7;--radius:0.5rem;
  --success:#15803d;--warning:#b45309;--destructive:#b91c1c;
  --font-sans:'Inter',system-ui,-apple-system,sans-serif;--font-mono:ui-monospace,"SF Mono",Menlo,monospace;
}
.dark{
  --background:#09090b;--foreground:#fafafa;--card:#18181b;--muted:#27272a;--muted-foreground:#a1a1aa;
  --primary:#fafafa;--border:#27272a;
  --success:#4ade80;--warning:#fbbf24;--destructive:#f87171;
}
*{box-sizing:border-box}
body{background:var(--background);color:var(--foreground);font-family:var(--font-sans);line-height:1.6;margin:0}
code{font-family:var(--font-mono);font-size:.85em;background:var(--muted);padding:.1rem .35rem;border-radius:.3rem}
.topbar{position:sticky;top:0;z-index:40;display:flex;align-items:center;gap:.8rem;padding:.6rem 1.1rem;
  border-bottom:1px solid var(--border);background:color-mix(in oklab,var(--background) 85%,transparent);backdrop-filter:blur(8px)}
.topbar .brand{font-weight:600;font-size:.9rem;white-space:nowrap}
.topbar .spacer{flex:1}
.search{flex:0 1 22rem;display:flex;align-items:center;gap:.5rem;border:1px solid var(--border);border-radius:calc(var(--radius)*.9);
  padding:.35rem .65rem;background:var(--card);color:var(--muted-foreground)}
.search svg{width:.95rem;height:.95rem;flex:0 0 auto}
.search input{border:0;background:transparent;color:var(--foreground);font:inherit;font-size:.85rem;width:100%;outline:none}
.iconbtn{width:2.1rem;height:2.1rem;border-radius:calc(var(--radius)*.8);border:1px solid var(--border);background:transparent;
  color:var(--muted-foreground);cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.iconbtn:hover{background:var(--muted);color:var(--foreground)}
.iconbtn:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
.iconbtn svg{width:1.05rem;height:1.05rem}
.shell{display:grid;grid-template-columns:13rem 1fr;gap:2rem;max-width:1100px;margin:0 auto;padding:1.5rem 1.5rem 6rem}
@media(max-width:820px){.shell{grid-template-columns:1fr}.snav{position:static;height:auto;border:0;padding:0}}
.snav{position:sticky;top:4rem;align-self:start;font-size:.85rem}
.snav a{display:flex;justify-content:space-between;align-items:center;gap:.5rem;padding:.3rem .5rem;border-radius:calc(var(--radius)*.7);
  color:var(--muted-foreground);text-decoration:none}
.snav a:hover,.snav a.active{background:var(--muted);color:var(--foreground)}
.snav .count{font-size:.74rem;color:var(--muted-foreground);font-variant-numeric:tabular-nums}
h1{font-size:1.55rem;margin:.2rem 0 .3rem}
.lede{color:var(--muted-foreground);font-size:.95rem;margin:0 0 1.5rem;max-width:62ch}
h2{font-size:1.1rem;margin:2.2rem 0 .8rem;display:flex;align-items:center;gap:.5rem;scroll-margin-top:4rem}
h2 .badge{font-size:.78rem;font-weight:500;color:var(--muted-foreground);background:var(--muted);border-radius:99px;padding:.05rem .5rem}
h3{font-size:.92rem;margin:1.3rem 0 .5rem;color:var(--muted-foreground);font-weight:600}
.meta-line{font-size:.78rem;color:var(--muted-foreground);margin:.2rem 0 1.2rem}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(8rem,1fr));gap:.7rem;margin:1rem 0}
.stat{border:1px solid var(--border);border-radius:var(--radius);background:var(--card);padding:.7rem .9rem}
.stat .lbl{font-size:.78rem;color:var(--muted-foreground);margin-bottom:.2rem}
.stat .val{font-size:1.5rem;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.covbar{display:flex;height:.55rem;border-radius:99px;overflow:hidden;margin:.9rem 0 .4rem;border:1px solid var(--border)}
.covbar span{display:block;height:100%}
.covleg{display:flex;flex-wrap:wrap;gap:1rem;font-size:.8rem;color:var(--muted-foreground);margin-bottom:.5rem}
.covleg .dot{display:inline-flex;align-items:center;gap:.4rem}
.covleg .dot::before{content:"";width:.55rem;height:.55rem;border-radius:99px;background:var(--d)}
.catalog{display:grid;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));gap:.7rem}
.item{text-align:left;border:1px solid var(--border);border-radius:var(--radius);background:var(--card);padding:.8rem .95rem;
  cursor:pointer;font:inherit;color:inherit;transition:border-color .15s,background-color .15s;display:flex;flex-direction:column;gap:.45rem}
.item:hover{border-color:color-mix(in oklab,var(--primary) 28%,var(--border));background:color-mix(in oklab,var(--muted) 50%,var(--card))}
.item:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
.item .t{font-weight:600;font-size:.9rem;font-family:var(--font-mono)}
.item .d{font-size:.82rem;color:var(--muted-foreground);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.item .foot{display:flex;align-items:center;gap:.5rem;margin-top:auto}
.pill{display:inline-flex;align-items:center;gap:.35rem;font-size:.73rem;font-weight:500;padding:.1rem .5rem;border-radius:99px;white-space:nowrap}
.pill::before{content:"";width:.42rem;height:.42rem;border-radius:99px;background:currentColor;flex:0 0 auto}
.pill.tested{color:var(--success);background:color-mix(in oklab,var(--success) 14%,transparent)}
.pill.partial{color:var(--warning);background:color-mix(in oklab,var(--warning) 16%,transparent)}
.pill.nottested{color:var(--destructive);background:color-mix(in oklab,var(--destructive) 14%,transparent)}
.pri{font-size:.71rem;font-weight:600;font-family:var(--font-mono);color:var(--muted-foreground);background:var(--muted);border-radius:99px;padding:.08rem .45rem}
.empty{color:var(--muted-foreground);font-size:.9rem;padding:1rem 0;display:none}
details{margin:.6rem 0;border:1px solid var(--border);border-radius:var(--radius);padding:.3rem .9rem;background:var(--card)}
summary{cursor:pointer;font-weight:600;font-size:.9rem;padding:.4rem 0}
ul.tight{margin:.4rem 0;padding-left:1.2rem}
ul.tight li{margin:.3rem 0;font-size:.88rem}
.health{padding-left:0}
.health li{border-bottom:1px solid var(--border);padding:.55rem 0;list-style:none;font-size:.88rem}
.health li:last-child{border-bottom:none}
.health .tag{font-size:.71rem;font-weight:600;font-family:var(--font-mono);border-radius:99px;padding:.06rem .45rem;margin-right:.5rem;white-space:nowrap}
.tag.sf{color:var(--warning);background:color-mix(in oklab,var(--warning) 16%,transparent)}
.tag.fork{color:var(--muted-foreground);background:var(--muted)}
.tag.nth{color:var(--muted-foreground);background:var(--muted)}
.scrim{position:fixed;inset:0;background:rgb(0 0 0 / .35);opacity:0;pointer-events:none;transition:opacity .2s;z-index:60}
.scrim.open{opacity:1;pointer-events:auto}
.drawer{position:fixed;top:0;right:0;height:100%;width:min(26rem,92vw);background:var(--card);border-left:1px solid var(--border);
  transform:translateX(100%);transition:transform .22s ease;z-index:70;display:flex;flex-direction:column;box-shadow:-12px 0 32px rgb(0 0 0 / .12)}
.drawer.open{transform:translateX(0)}
.drawer .dhead{display:flex;align-items:center;gap:.6rem;padding:1rem 1.1rem;border-bottom:1px solid var(--border)}
.drawer .dhead .t{font-weight:600;flex:1;font-family:var(--font-mono);font-size:.95rem}
.drawer .dbody{padding:1.1rem;overflow-y:auto}
.drawer .row{margin:0 0 .9rem}
.drawer .row .rl{font-size:.74rem;text-transform:uppercase;letter-spacing:.03em;color:var(--muted-foreground);margin-bottom:.2rem}
.drawer .row .rv{font-size:.9rem}
@media print{.topbar,.snav,.scrim,.drawer{display:none}.shell{grid-template-columns:1fr}details{open:true}body{background:#fff;color:#000}}
</style>
</head>
<body>
<header class="topbar">
  <span class="brand" id="brand"></span>
  <span class="spacer"></span>
  <label class="search">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
    <input id="q" type="search" placeholder="Buscar flujo..." aria-label="Buscar flujo">
  </label>
  <button class="iconbtn" onclick="window.print()" aria-label="Imprimir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z"/></svg></button>
  <button id="theme-toggle" class="iconbtn" aria-label="Cambiar tema claro/oscuro"></button>
</header>
<div class="shell">
  <nav class="snav" aria-label="Secciones">
    <a href="#resumen" class="active">Resumen</a>
    <a href="#gaps">Donde falta test <span class="count" id="snav-gaps"></span></a>
    <a href="#flujos">Flujos <span class="count" id="snav-flows"></span></a>
    <a href="#rutas">Rutas</a>
    <a href="#salud">Salud</a>
  </nav>
  <main>
    <h1 id="resumen"></h1>
    <p class="meta-line" id="meta-line"></p>
    <p class="lede" id="intro"></p>
    <div class="stats" id="stats"></div>
    <div class="covbar" id="covbar"></div>
    <div class="covleg" id="covleg"></div>

    <h2 id="gaps">Donde falta test <span class="badge" id="gaps-badge"></span></h2>
    <p class="lede" id="gaps-lede"></p>
    <div class="catalog" id="gaps-cat"></div>

    <h2 id="flujos">Todos los flujos <span class="badge" id="fcount"></span></h2>
    <p class="lede">Cada card es un flujo de usuario. El pill de color dice el estado de test (verde listo, ambar parcial, rojo sin test) y el badge la prioridad (P0 critico, P1 importante, P2 menor). Toca una card para el detalle.</p>
    <div id="flow-groups"></div>
    <p class="empty" id="empty">Ningun flujo coincide con la busqueda.</p>

    <h2 id="rutas">Rutas de la app</h2>
    <div id="routes"></div>

    <h2 id="salud">Salud del proyecto</h2>
    <ul class="health" id="health"></ul>
  </main>
</div>
<div class="scrim" id="scrim"></div>
<aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-labelledby="dtitle">
  <div class="dhead">
    <span class="t" id="dtitle"></span>
    <button class="iconbtn" id="dclose" aria-label="Cerrar panel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
  </div>
  <div class="dbody" id="dbody"></div>
</aside>
<script>var MODEL=__MODEL_JSON__;</script>
<script>
(function(){
  var root=document.documentElement,tb=document.getElementById('theme-toggle');
  var SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
  function rd(){try{return localStorage.getItem('theme')}catch(e){return null}}
  function sv(t){try{localStorage.setItem('theme',t)}catch(e){}}
  function ap(t){root.classList.toggle('dark',t==='dark');if(tb)tb.innerHTML=t==='dark'?SUN:MOON}
  var th=rd()||(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');ap(th);
  if(tb)tb.addEventListener('click',function(){th=root.classList.contains('dark')?'light':'dark';ap(th);sv(th)});

  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  var ST_LABEL={tested:'tested',partial:'partial',nottested:'not-tested'};
  var meta=MODEL.meta||{},stats=MODEL.stats||{},flows=MODEL.flows||[],cats=MODEL.cats||[];

  document.title=meta.title||'Mapa de features y cobertura';
  document.getElementById('brand').textContent=meta.brand||meta.project||'Features y cobertura';
  document.getElementById('resumen').textContent=meta.title||'Mapa de features y cobertura de test';
  document.getElementById('intro').textContent=meta.intro||'';
  document.getElementById('meta-line').textContent='Generado '+(meta.generated_at||'')+' desde '+Object.keys(MODEL.source_manifest||{}).length+' fuentes. Regenerar con el skill feature-coverage-map.';

  /* stats */
  var statDefs=[['Flujos totales',stats.total],['Con test',stats.tested],['Cobertura',(stats.coverage_pct||0)+'%'],['Gaps',stats.gaps],['Bugs conocidos',stats.bugs_known]];
  document.getElementById('stats').innerHTML=statDefs.map(function(s){return '<div class="stat"><div class="lbl">'+esc(s[0])+'</div><div class="val">'+esc(s[1])+'</div></div>'}).join('');

  /* coverage bar */
  var t=stats.total||1;
  document.getElementById('covbar').innerHTML=
    '<span style="width:'+(100*(stats.tested||0)/t)+'%;background:var(--success)"></span>'+
    '<span style="width:'+(100*(stats.partial||0)/t)+'%;background:var(--warning)"></span>'+
    '<span style="width:'+(100*(stats.nottested||0)/t)+'%;background:var(--destructive)"></span>';
  document.getElementById('covleg').innerHTML=
    '<span class="dot" style="--d:var(--success)">'+(stats.tested||0)+' con test</span>'+
    '<span class="dot" style="--d:var(--warning)">'+(stats.partial||0)+' parciales</span>'+
    '<span class="dot" style="--d:var(--destructive)">'+(stats.nottested||0)+' sin test</span>';

  flows.forEach(function(f,i){f._i=i});
  function cardHTML(f){
    return '<button class="item" data-i="'+f._i+'">'
      +'<div class="t">'+esc(f.n)+'</div>'
      +'<div class="d">'+esc(f.d||'')+'</div>'
      +'<div class="foot"><span class="pill '+f.st+'">'+ST_LABEL[f.st]+'</span><span class="pri">'+esc(f.pri)+'</span></div>'
      +'</button>';
  }

  /* gaps, ordered by urgency: P0 partial first, then nottested, then the rest */
  var gaps=flows.filter(function(f){return f.st!=='tested'}).slice().sort(function(a,b){
    function score(f){if(f.st==='partial'&&f.pri==='P0')return 0;if(f.st==='nottested')return 1;return 2}
    return score(a)-score(b);
  });
  document.getElementById('gaps-cat').innerHTML=gaps.map(cardHTML).join('');
  document.getElementById('gaps-badge').textContent=gaps.length+' flujos';
  document.getElementById('snav-gaps').textContent=gaps.length;
  var p0gap=gaps.filter(function(f){return f.pri==='P0'})[0];
  document.getElementById('gaps-lede').innerHTML='Lo que primero conviene mirar. El orden no es alfabetico: '+
    (p0gap?('el mas urgente es <code>'+esc(p0gap.n)+'</code>, porque es P0 (critico) y aun esta '+ST_LABEL[p0gap.st]+'. '):'')+
    'Un flujo "parcial" tiene algun test pero no cubre todos sus caminos; "sin test" no tiene ninguno.';

  /* all flows grouped by category */
  document.getElementById('flow-groups').innerHTML=cats.map(function(cat){
    var inCat=flows.filter(function(f){return f.cat===cat});
    if(!inCat.length)return '';
    return '<div class="flow-group" data-cat="'+esc(cat)+'"><h3>'+esc(cat)+' <span class="badge" style="font-weight:500">'+inCat.length+'</span></h3>'
      +'<div class="catalog">'+inCat.map(cardHTML).join('')+'</div></div>';
  }).join('');
  document.getElementById('fcount').textContent=flows.length;
  document.getElementById('snav-flows').textContent=flows.length;

  /* routes */
  var routes=MODEL.routes||{};
  document.getElementById('routes').innerHTML='<details open><summary>Mapa de rutas</summary>'+
    Object.keys(routes).map(function(g){
      return '<h3>'+esc(g)+'</h3><ul class="tight">'+routes[g].map(function(r){
        return '<li><code>'+esc(r[0])+'</code>'+(r[1]?': '+esc(r[1]):'')+'</li>';
      }).join('')+'</ul>';
    }).join('')+'</details>';

  /* health */
  var health=MODEL.health||[];
  var SEV={sf:'should-fix',fork:'fork-scoped',nth:'nice-to-have'};
  document.getElementById('health').innerHTML=health.length?health.map(function(h){
    return '<li><span class="tag '+(h.sev||'nth')+'">'+esc(SEV[h.sev]||h.sev||'')+'</span> <strong>'+esc(h.label||'')+'</strong> '+esc(h.text||'')+'</li>';
  }).join(''):'<li>Sin items de salud registrados.</li>';

  /* drawer */
  var drawer=document.getElementById('drawer'),scrim=document.getElementById('scrim'),
      dtitle=document.getElementById('dtitle'),dbody=document.getElementById('dbody'),last=null;
  function openD(i){
    var f=flows[i];dtitle.textContent=f.n;
    var rows=[['Categoria',esc(f.cat)],['Prioridad',esc(f.pri)+(f.pri==='P0'?' (critico)':f.pri==='P1'?' (importante)':' (menor)')],
      ['Estado de test','<span class="pill '+f.st+'">'+ST_LABEL[f.st]+'</span>']];
    if(f.d)rows.push(['Que es',esc(f.d)]);
    if(f.why)rows.push([f.st==='tested'?'Nota':'Por que es un gap',esc(f.why)]);
    dbody.innerHTML=rows.map(function(r){return '<div class="row"><div class="rl">'+r[0]+'</div><div class="rv">'+r[1]+'</div></div>'}).join('');
    drawer.classList.add('open');scrim.classList.add('open');
  }
  function closeD(){drawer.classList.remove('open');scrim.classList.remove('open');if(last)last.focus()}
  document.body.addEventListener('click',function(e){var b=e.target.closest('.item');if(!b)return;last=b;openD(+b.getAttribute('data-i'))});
  document.getElementById('dclose').addEventListener('click',closeD);
  scrim.addEventListener('click',closeD);
  document.addEventListener('keydown',function(e){if(e.key==='Escape')closeD()});

  /* search */
  var fcount=document.getElementById('fcount'),empty=document.getElementById('empty'),groups=document.getElementById('flow-groups');
  document.getElementById('q').addEventListener('input',function(e){
    var qv=e.target.value.trim().toLowerCase(),shown=0;
    groups.querySelectorAll('.flow-group').forEach(function(g){
      var any=0;
      g.querySelectorAll('.item').forEach(function(b){
        var hit=b.textContent.toLowerCase().indexOf(qv)>=0;b.style.display=hit?'':'none';if(hit){any++;shown++}
      });
      g.style.display=any?'':'none';
    });
    fcount.textContent=shown;empty.style.display=shown?'none':'block';
  });

  /* scrollspy */
  var links={};document.querySelectorAll('.snav a').forEach(function(a){links[a.getAttribute('href').slice(1)]=a});
  var ids=Object.keys(links);
  function spy(){
    var cur=ids[0];
    ids.forEach(function(id){var el=document.getElementById(id);if(el&&el.getBoundingClientRect().top<=120)cur=id});
    if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-2)cur=ids[ids.length-1];
    for(var k in links)links[k].classList.toggle('active',k===cur);
  }
  window.addEventListener('scroll',spy,{passive:true});spy();
})();
</script>
</body>
</html>
"""


def strip_dashes(obj):
    """Replace em/en dashes with an ASCII hyphen everywhere in the model.

    Doc sources (esp. app-snapshot route descriptions) use em-dashes; the user's
    house rule bans em/en dashes in files, and the generated HTML IS a file. The
    dash can arrive from ANY string field, so sanitize the whole model centrally.
    """
    if isinstance(obj, str):
        return obj.replace("\u2014", "-").replace("\u2013", "-")  # em-dash, en-dash
    if isinstance(obj, list):
        return [strip_dashes(x) for x in obj]
    if isinstance(obj, dict):
        return {k: strip_dashes(v) for k, v in obj.items()}
    return obj


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True, help="completed model.json")
    ap.add_argument("--out", required=True, help="output HTML path")
    args = ap.parse_args()

    with open(args.model, "r", encoding="utf-8") as f:
        model = strip_dashes(json.load(f))

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    model.setdefault("meta", {})["generated_at"] = generated_at
    manifest = model.get("source_manifest", {})

    # Escape "<" to its JS/JSON unicode form so a model/manifest string containing
    # "</script>" or "<!--" cannot break out of the <script> context and inject DOM
    # (json.dumps does NOT do this). Valid in both JS string literals and JSON, decodes
    # back to "<" at parse time; the DOM build still routes through the JS esc() helper.
    def safe_json(obj):
        return json.dumps(obj, ensure_ascii=False).replace("<", "\\u003c")

    title = model["meta"].get("title", "Mapa de features y cobertura de test")
    html = TEMPLATE
    html = html.replace("__TITLE__", title.replace("<", "").replace(">", ""))
    html = html.replace("__GENERATED_AT__", generated_at)
    html = html.replace("__MANIFEST__", safe_json(manifest))
    html = html.replace("__MODEL_JSON__", safe_json(model))

    with open(args.out, "w", encoding="utf-8") as f:
        f.write(html)
    sys.stderr.write(f"wrote {args.out} ({len(html)} bytes, generated {generated_at})\n")


if __name__ == "__main__":
    main()
