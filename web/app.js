{
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (s) => esc(String(s).replace(/-(?=\d)/g, "−"));
const pct = (v) => (v == null ? txt("why.none") : Math.round(v * 100) + "%");
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("algorhythm." + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("algorhythm." + k, JSON.stringify(v)); } catch {} },
};

/* ---------- choices of the reader: page language, code language, pictures ---------- */
const langs = Object.keys(D.lang), progs = Object.keys(D.code);
const asked = new URLSearchParams(location.search).get("lang");
const known = (list, ...wishes) => wishes.find((w) => list.includes(w)) ?? list[0];
const U = {
  lang: known(langs, asked, store.get("lang", ""), ...navigator.languages.flatMap((l) => [l, l.split("-")[0]])),
  prog: known(progs, store.get("prog", "")),
  art: known(D.sets, store.get("art", "")),
};

/* ---------- words: all of them live in lang/, keys are always written out in full ---------- */
let X, plural;
const fill = (t, args = {}, show = String) => (typeof t === "string" ? t : t[plural.select(args.n)] ?? t.other)
  .replace(/\{(\w+)\}/g, (_, k) => [args[k]].flat().map(show).join(", "));
const txt = (key, args) => fill(key.split(".").reduce((o, k) => o[k], X.page), args);
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const pname = (p) => X.patterns[p].name, mname = (k) => X.markers[k].name, aname = (id) => X.antimarkers[id].name;
const code = (key) => D.code[U.prog].skeletons[key].replace(/\{\{([\w-]+)\}\}/g, (_, k) => X.code[key][k]);
const src = (name) => (U.art === D.sets[0] ? D.img[name] : `img/${U.art}/${name}.webp`);

const INK = { memory: "A", monotone: "B", traverse: "C", reuse: "D" };
const P = D.patterns, M = D.markers, V = D.votes, E = D.evidence;
const ANTI = Object.fromEntries(D.anti.map((a) => [a.id, a]));
const ink = (p) => INK[P[p].family];
const strongest = (key) => Object.entries(V.votes[key] || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || M[key].for[0];
const detect = makeDetector(D);
const lc = (n) => `https://leetcode.com/problems/${D.links[n]}/`;
const pic = (p) => `<div class="pic"><img src="${src(p)}" alt=""></div>`;

/* ---------- painting a statement ---------- */
// Knob phrases are underlined inside and outside the marks, and each one ends with the number of its knob.
function underline(text, a, b, places) {
  const cuts = [...new Set([a, b, ...places.flatMap((p) => [p.a, p.b]).filter((x) => x > a && x < b)])].sort((x, y) => x - y);
  return cuts.slice(1).map((to, i) => {
    const part = esc(text.slice(cuts[i], to)), inside = places.some((p) => p.a <= cuts[i] && to <= p.b);
    return (inside ? `<u class="knob">${part}</u>` : part) + places.filter((p) => p.b === to).map((p) => `<sup class="kn">${p.n}</sup>`).join("");
  }).join("");
}
function paint(text, res, { bare = false, sel = null, places = [] } = {}) {
  const all = [];
  for (const [id, at] of Object.entries(res.fired)) for (const [a, b] of at) all.push({ a, b, id, cut: 1, w: 99 });
  for (const [key, at] of Object.entries(res.found)) {
    const w = Math.max(0, ...Object.values(V.votes[key] || {}));
    for (const [a, b] of at) all.push({ a, b, id: key, cut: 0, w });
  }
  all.sort((x, y) => y.w - x.w || (y.b - y.a) - (x.b - x.a));
  const keep = [];
  for (const s of all) if (!keep.some((k) => s.a < k.b && k.a < s.b)) keep.push(s);
  keep.sort((x, y) => x.a - y.a);
  let out = "", at = 0;
  const named = new Set();
  for (const s of keep) {
    out += underline(text, at, s.a, places);
    const best = s.cut ? null : strongest(s.id);
    const vote = best && V.votes[s.id]?.[best];
    const first = !named.has(s.cut + s.id);
    named.add(s.cut + s.id);
    const tag = s.cut
      ? "✕ " + (ANTI[s.id].from === ANTI[s.id].to ? txt("read.stay", { name: pname(ANTI[s.id].from) }) : `${pname(ANTI[s.id].from)} → ${pname(ANTI[s.id].to)}`)
      : `${pname(best)}${vote ? " +" + vote : ""}`;
    const on = sel && sel.id === s.id && !!sel.cut === !!s.cut;
    out += `<mark class="${s.cut ? "cut" : ink(best)}${on ? " on" : ""}${bare ? " bare" : ""}"`
      + (bare ? "" : ` tabindex="0" role="button" data-id="${s.id}" data-cut="${s.cut}"`)
      + `>${underline(text, s.a, s.b, places)}${first ? `<b>${esc(tag)}</b>` : ""}</mark>`;
    at = s.b;
  }
  return out + underline(text, at, text.length, places);
}

/* ---------- reader ---------- */
const R = { lc: store.get("lc", 560), own: store.get("own", ""), ownOn: false, sel: null };
const byLc = Object.fromEntries(D.problems.map((p) => [p.lc, p]));
if (!byLc[R.lc]) R.lc = 560;
const pairOf = (n) => D.pairs.flatMap(([a, b]) => (a === n ? [b] : b === n ? [a] : []))[0];

$("problem").innerHTML = D.problems.slice().sort((a, b) => a.lc - b.lc)
  .map((p) => `<option value="${p.lc}">${p.lc}. ${esc(p.title)}</option>`).join("");

function dots(p, res) {
  const cells = Array(V.prior[p]).fill("habit");
  for (const key of Object.keys(res.found)) for (let i = 0; i < (V.votes[key]?.[p] || 0); i++) cells.push("");
  let minus = 0;
  for (const id of Object.keys(res.fired)) {
    const a = ANTI[id];
    if (a.from === a.to) continue;
    if (a.to === p) for (let i = 0; i < V.anti[id][1]; i++) cells.push("add");
    if (a.from === p) minus -= V.anti[id][0];
  }
  for (let i = cells.length - 1; i >= 0 && minus > 0; i--, minus--) cells[i] = "minus";
  return cells.map((c) => `<i class="${c}"></i>`).join("");
}

function drawReader() {
  const prob = R.ownOn ? null : byLc[R.lc];
  const text = prob ? prob.text : R.own;
  const res = detect(text);
  const top = res.order[0];
  const silent = !Object.keys(res.found).length;
  const rec = recipeOf(prob, text, silent ? null : top);
  if (!R.sel || !(R.sel.cut ? res.fired : res.found)[R.sel.id]) {
    const cut = Object.keys(res.fired)[0];
    const mark = Object.keys(res.found).sort((a, b) => (V.votes[b]?.[top] || 0) - (V.votes[a]?.[top] || 0))[0];
    R.sel = cut ? { id: cut, cut: 1 } : mark ? { id: mark, cut: 0 } : null;
  }
  $("problem").value = R.lc;
  $("problem").disabled = R.ownOn;
  const pair = prob && pairOf(prob.lc);
  $("pair").hidden = !pair;
  $("pair").textContent = pair ? txt("read.pair", { lc: pair }) : "";
  $("own").textContent = R.ownOn ? txt("read.back") : txt("read.own");
  $("own").setAttribute("aria-expanded", R.ownOn);
  $("ownbox").hidden = !R.ownOn;

  $("sheet").innerHTML = (prob ? `<span class="num"><a href="${lc(prob.lc)}">${prob.lc}. ${esc(prob.title)}</a>, ${esc(txt("read.retold"))}</span>` : "")
    + (text.trim() ? paint(text, res, { sel: R.sel, places: rec?.places }) : `<span class="soft">${esc(txt("read.empty"))}</span>`);

  const miss = prob && prob.main !== top;
  const fair = miss && prob.also.includes(top);
  $("verdict").innerHTML = pic(top)
    + `<h2>${esc(silent ? txt("read.silent") : pname(top))}</h2><p>${esc(silent ? txt("read.silentwhy") : X.patterns[top].gist + ".")}</p>`
    + `<ul class="votes">` + res.order.slice(0, 5).map((p) =>
      `<li class="${ink(p)}"><button data-p="${p}" title="${esc(txt("read.open"))}"><span class="nm">${esc(pname(p))}</span><span class="dots">${dots(p, res)}</span><span class="sc">${res.score[p]}</span></button></li>`).join("") + `</ul>`
    + `<div class="key small soft"><span class="dots ${ink(top)}"><i class="habit"></i> ${esc(txt("read.habit"))}</span><span class="dots ${ink(top)}"><i></i> ${esc(txt("read.vote"))}</span><span class="dots"><i class="add"></i> ${esc(txt("read.added"))}</span><span class="dots"><i class="minus"></i> ${esc(txt("read.removed"))}</span></div>`
    + (prob ? `<div class="note">${miss ? `<p><b>${esc(fair ? txt("read.fair", { name: pname(prob.main) }) : txt("read.miss", { name: pname(prob.main) }))}</b></p>` : ""}<p>${num(X.problems[prob.lc])}</p></div>` : "");

  const looks = { given: txt("read.given"), asked: txt("read.asked"), limits: txt("read.limits") };
  $("looks").innerHTML = Object.entries(looks).map(([look, title]) => {
    const keys = Object.keys(res.found).filter((k) => M[k].look === look);
    return `<div><h3>${esc(title)}</h3><div class="chips">${keys.map((k) => `<button class="chip ${ink(strongest(k))}${!R.sel?.cut && R.sel?.id === k ? " on" : ""}" data-id="${k}" data-cut="0">${esc(mname(k))}</button>`).join("") || `<span class="soft">${esc(txt("read.nomarkers"))}</span>`}</div></div>`;
  }).join("") + `<div><h3>${esc(txt("read.cancelled"))}</h3><div class="chips">${Object.keys(res.fired).map((id) => `<button class="chip cut${R.sel?.cut && R.sel.id === id ? " on" : ""}" data-id="${id}" data-cut="1">${esc(aname(id))}</button>`).join("") || `<span class="soft">${esc(txt("read.noanti"))}</span>`}</div></div>`;
  $("why").innerHTML = R.sel ? why(R.sel) : "";
  drawRecipe(rec, prob);
  if (W.lc !== (prob?.lc ?? 0) || W.words !== U.lang + U.prog) drawSolve(prob);
}

const bar = (label, v, cls, inkCls = "") => `<div class="bar ${inkCls}"><span>${esc(label)}</span><i class="${cls}" style="width:${Math.max(1, (v || 0) * 100)}%"></i><b>${pct(v)}</b></div>`;

function why({ id, cut }) {
  if (cut) {
    const a = ANTI[id], e = E.anti[id], same = a.from === a.to, w = X.antimarkers[id];
    const from = pname(a.from), to = pname(a.to);
    const demo = D.runs[a.from].findIndex((r) => r.anti === id);
    return `<div><p class="soft">${esc(txt("why.anti", { name: w.name }))}</p><p class="big">${esc(w.broken)}</p><p style="margin-top:12px">${esc(w.fix)}</p>${a.breaks ? `<p class="soft" style="margin-top:12px">${esc(txt("recipe.breaks", { question: X.questions[a.breaks] }))}</p>` : ""}
      <p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">${demo > 0 ? `<a class="btn main" href="#p-${a.from}" data-run="${demo}">${esc(txt("why.demo"))}</a>` : ""}<a class="btn" href="#p-${a.to}">${esc(same ? txt("why.open", { name: to }) : txt("why.go", { name: to }))}</a></p></div>
      <div>${e.n < 4 ? `<p>${esc(txt("why.few", { n: e.n }))}</p>`
        : `<p class="soft">${esc(txt("why.compare", { n: e.n }))}</p><div class="bars">${bar(txt("why.without", { name: from }), e.from[0], "base")}${bar(txt("why.with", { name: from }), e.from[1], "blk")}${same ? "" : bar(txt("why.without", { name: to }), e.to[0], "base", ink(a.to)) + bar(txt("why.with", { name: to }), e.to[1], "", ink(a.to))}</div>`}</div>`;
  }
  const seen = V.seen[id], share = Object.entries(seen.share).sort((a, b) => b[1] - a[1]);
  return `<div><p class="soft">${esc(txt("why.marker", { name: mname(id) }))}</p><p class="big">${esc(X.markers[id].why)}</p></div>
    <div>${share.length ? `<p class="soft">${esc(txt("why.share", { n: seen.n }))}</p><div class="bars">${share.map(([p, v]) => bar(pname(p), v, "", ink(p)) + bar(txt("why.all"), V.base[p], "base")).join("")}</div>`
      : `<p>${esc(txt("why.byhand"))}</p>`}</div>`;
}

/* ---------- recipe: phrase, knob, line of code, neighbours ---------- */
const kname = (engine, knob) => X.engines[engine][knob].name;
const kvalue = (engine, knob, value, names) => (value ? fill(X.engines[engine][knob][value], { ...D.engines[engine].names, ...names }) : txt("recipe.unset"));

const serves = Object.fromEntries(Object.entries(D.engines).flatMap(([e, v]) => [e, ...(v.serves || [])].map((p) => [p, e])));
const js = (v) => (Array.isArray(v) ? `[${v.map(js).join(", ")}]` : JSON.stringify(v));
const familyOf = (key) => Object.fromEntries(Object.entries(D.recipes).filter(([, r]) => r.engine === key));
const inside = (args) => js(args).slice(1, -1);
// What the page knows about the knobs of this statement, or null when its pattern has no engine.
function recipeOf(prob, text, top) {
  const known = prob && D.recipes[prob.lc], odd = prob && D.exceptions[prob.lc];
  if (odd) return { key: odd.engine, odd, text };
  const key = known ? known.engine : prob ? null : serves[top];
  if (!D.engines[key]) return null;
  const engine = D.engines[key], read = tune(text, engine), order = Object.keys(engine.knobs);
  const chosen = known ? known.knobs : Object.fromEntries(Object.entries(read).map(([k, r]) => [k, r.value]));
  const places = order.flatMap((knob, i) => (read[knob]?.at || []).slice(0, 1).map(([a, b]) => ({ a, b, n: i + 1 })));
  const names = known ? namesFor(engine, known, D.tests[prob.lc], D.code[U.prog]) : engine.names;
  return { key, engine, read, order, chosen, places, names, known, text };
}
// Where the value of a knob came from. The page never hides that a phrase was silent or misleading.
function source(r, knob) {
  const got = r.read[knob], quote = got?.at && r.text.slice(...got.at[0]), values = Object.keys(r.engine.knobs[knob]);
  if (got && got.value !== r.chosen[knob]) return [quote ? txt("recipe.wrong", { phrase: quote, value: kvalue(r.key, knob, got.value, r.names) }) : txt("recipe.silent"), "none"];
  if (!got) return [r.known ? txt("recipe.silent") : txt("recipe.open", { options: values.map((v) => kvalue(r.key, knob, v, r.names)).join("; ") }), "none"];
  if (got.how === "phrase") return [txt("recipe.phrase", { phrase: quote }), ""];
  return [got.how === "needs" ? txt("recipe.needs", { n: r.order.indexOf(got.by) + 1 }) : txt("recipe.usual"), ""];
}
// The usual value adds nothing of its own, so its lines count as shared code.
const numberOf = (r, knob) => (knob && !r.engine.knobs[knob][r.chosen[knob]]?.usual ? r.order.indexOf(knob) + 1 : 0);

function drawRecipe(r, prob) {
  const box = $("recipe");
  box.hidden = !r;
  if (!r) return;
  box.className = "wrap band " + ink(r.key);
  if (r.odd) {
    box.innerHTML = `${drawForm(r, prob)}<h2 style="margin-top:44px">${esc(txt("recipe.exception", { name: pname(r.key) }))}</h2><p style="margin-top:12px;max-width:46em">${esc(X.recipes[prob.lc])}</p>${drawLadder(r, prob)}`;
    return;
  }
  const code = assemble(D.code[U.prog].engines[r.key], r.chosen, r.names);
  const near = neighbours(r.engine, r.chosen, familyOf(r.key), prob?.lc);
  box.innerHTML = `${drawForm(r, prob)}<h2 style="margin-top:44px">${esc(txt("recipe.title"))}</h2><p style="margin-top:8px;max-width:46em">${esc(txt("recipe.intro", { name: pname(r.key) }))}</p>
    <div class="note"><h3>${esc(txt("recipe.check"))}</h3><p style="margin-top:6px"><b>${esc(X.patterns[r.key].check)}</b> ${esc(r.known ? X.recipes[prob.lc] : txt("recipe.own"))}</p></div>
    <div class="recipe"><div><h3>${esc(txt("recipe.knobs"))}</h3><ol class="knobs">${r.order.map((knob, i) => {
      const [said, cls] = source(r, knob);
      return `<li data-n="${i + 1}" tabindex="0"><span class="kn">${i + 1}</span><div><p class="small soft">${esc(kname(r.key, knob))}</p><p><b>${esc(kvalue(r.key, knob, r.chosen[knob], r.names))}</b></p><p class="small said ${cls}">${esc(said)}</p></div></li>`;
    }).join("")}</ol></div>
    <div><div class="codehead" style="margin-top:0"><h3>${esc(txt("recipe.code"))}</h3>${progPick()}</div>
      ${prob ? "" : `<p class="small soft" style="margin:8px 0">${esc(txt("recipe.start", { whole: E.engines[r.key].whole[0], all: E.engines[r.key].whole[1] }))}</p>`}
      <pre class="lines">${code.map(([line, knob]) => `<span class="ln" data-n="${(line && numberOf(r, knob)) || ""}">${esc(line)}\n</span>`).join("")}</pre>
      ${prob ? `<p style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">${ENGINES[D.code[U.prog].engine] ? `<button class="btn main" data-do="recipe">${esc(txt("recipe.run"))}</button>` : ""}<button class="btn" data-do="">${esc(txt("recipe.write"))}</button></p>` : ""}</div></div>
    ${drawLadder(r, prob)}
    <h3 style="margin-top:32px">${esc(txt("recipe.near"))}</h3><div class="rows" style="margin-top:12px">${near.map(([n, knobs]) => `<div class="row near"><div><a href="#lc-${n}"><b>${n}. ${esc(byLc[n].title)}</b></a><p class="small soft">${esc(txt("recipe.apart", { n: knobs.length }))}</p></div><ul>${knobs.map((k) =>
      `<li><span class="soft">${esc(kname(r.key, k))}:</span> ${esc(kvalue(r.key, k, r.chosen[k], r.names))} → <b>${esc(kvalue(r.key, k, D.recipes[n].knobs[k], D.recipes[n].names))}</b></li>`).join("")}</ul></div>`).join("")}</div>`;
  light(1);
}
// The form of the input: what it must become, how to see it, and whether the order and the repeats mean anything.
function drawForm(r, prob) {
  const hint = (name) => { const m = r.text.match(new RegExp(D.shapes[name].re, "i")); return m && m[0]; };
  const head = `<h2>${esc(txt("form.title"))}</h2><p style="margin-top:8px;max-width:46em">${esc(txt("form.intro"))}</p>`;
  const about = (name) => `<h3>${esc(X.shapes[name].name)}</h3><dl><div><dt>${esc(txt("form.when"))}</dt><dd>${esc(X.shapes[name].when)}</dd></div><div><dt>${esc(txt("form.gives"))}</dt><dd>${esc(X.shapes[name].gives)}</dd></div></dl>`;
  const hinted = Object.keys(D.shapes).filter(hint);
  if (!prob) return head + (hinted.length ? `<p style="margin-top:18px"><b>${esc(txt("form.maybe"))}</b></p><div class="forms">${hinted.map((n) => `<div>${about(n)}<p class="small soft">${esc(txt("form.phrase", { phrase: hint(n) }))}</p></div>`).join("")}</div>` : `<div class="note"><p>${esc(txt("form.nothing"))}</p></div>`);
  const own = D.recipes[prob.lc] || D.exceptions[prob.lc], name = own.shape || "as-is", f = D.freedom[prob.lc], view = D.views[prob.lc];
  const said = own.shape ? (hint(name) ? txt("form.phrase", { phrase: hint(name) }) : txt("form.silent")) : hinted.length ? txt("form.extra", { phrase: hint(hinted[0]), name: X.shapes[hinted[0]].name }) : "";
  const test = f ? [f.order === true ? txt("form.free") : f.order ? txt("form.fixed", { a: inside(f.order[0]), x: js(f.order[1]), b: inside(f.order[2]), y: js(f.order[3]) }) : "", f.copies === true ? txt("form.copies") : ""].filter(Boolean) : [];
  const code = D.code[U.prog].shapes[prob.lc];
  const users = Object.entries({ ...D.recipes, ...D.exceptions }).filter(([, v]) => (v.parts || []).includes(prob.lc)).map(([n]) => n);
  return head + `<div class="recipe"><div>${about(name)}${said ? `<p class="small soft">${esc(said)}</p>` : ""}${test.length ? `<div class="note">${test.map((s) => `<p>${rich(num(s)).replace(/&amp;/g, "&")}</p>`).join("")}<p class="small soft">${esc(txt("form.checked", { n: D.ladder[prob.lc].tried }))}</p></div>` : ""}</div>
    <div>${view ? `<div class="turn"><p class="small soft">${esc(txt("form.input"))}</p><pre>${num(view[0])}</pre><p class="small soft">${esc(txt("form.became"))}</p><pre class="done">${num(view[1])}</pre></div>` : ""}
      ${view && code ? `<h3 style="margin-top:18px">${esc(txt("form.change"))}</h3><pre style="margin-top:8px">${esc(code)}</pre>` : ""}
      ${own.parts?.some((p) => p !== name) ? `<h3 style="margin-top:18px">${esc(txt("form.parts"))}</h3><ol class="parts">${own.parts.map((p) => `<li>${byLc[p] ? `<a href="#lc-${p}"><b>${p}. ${esc(byLc[p].title)}</b></a>` : `<b>${esc(X.shapes[p].name)}</b>`}</li>`).join("")}</ol>` : ""}
      ${users.length ? `<h3 style="margin-top:18px">${esc(txt("form.inside"))}</h3><ul class="parts">${users.map((n) => `<li><a href="#lc-${n}"><b>${n}. ${esc(byLc[n].title)}</b></a></li>`).join("")}</ul>` : ""}</div></div>`;
}
// Lines without the indent they all share.
const flush = (lines) => { const cut = Math.min(...lines.map((l) => l.search(/\S/))); return lines.map((l) => l.slice(cut)); };
// The steps were counted on the main code language. Another language gets the names of the knobs instead of lines.
function drawLadder(r, prob) {
  if (!prob) return "";
  const { steps, tried } = D.ladder[prob.lc], main = progs[0], seen = new Set(), last = readCases(D.tests[prob.lc].cases)[0];
  const code = r.known && assemble(D.code[main].engines[r.key], r.chosen, namesFor(r.engine, r.known, D.tests[prob.lc], D.code[main]));
  const say = ({ lines }) => {
    if (!code) return "";
    const fresh = lines.filter((n) => !seen.has(n)), list = fresh.length ? fresh : lines;
    list.forEach((n) => seen.add(n));
    if (U.prog !== main) return `<p class="small soft">${esc(txt("ladder.knobs"))}</p><p class="small">${esc([...new Set(list.map((n) => code[n - 1][1]).map((k) => (k ? kname(r.key, k) : txt("ladder.shared"))))].join("; "))}</p>`;
    return `<p class="small soft">${esc(fresh.length ? txt("ladder.new") : txt("ladder.again"))}</p><pre>${flush(list.map((n) => code[n - 1][0])).map(esc).join("\n")}</pre>`;
  };
  const row = (args, want, more) => `<li><div><code>${num(spellCalls(inside(args), D.tests[prob.lc]))}</code><span> → </span><b>${num(js(want))}</b></div>${more}</li>`;
  return `<h3 style="margin-top:36px">${esc(txt("ladder.title"))}</h3><p style="margin-top:6px;max-width:46em">${esc(txt("ladder.intro", { n: tried }))}</p>
    <ol class="ladder">${steps.map((s) => row(s.args, s.want, `<div>${say(s)}</div>`)).join("")}${row(last.args, last.want, `<div><p><b>${esc(txt("ladder.full"))}</b></p><p style="margin-top:8px"><button class="btn" data-do="">${esc(txt("ladder.run"))}</button></p></div>`)}</ol>`;
}
function light(n) { for (const el of $("recipe").querySelectorAll("[data-n]")) el.classList.toggle("on", el.dataset.n === String(n)); }
for (const event of ["click", "focusin", "pointerover"]) $("recipe").addEventListener(event, (e) => { const el = e.target.closest("[data-n]"); if (el?.dataset.n) light(el.dataset.n); });
$("recipe").addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (!b) return;
  if (W.stage) W.runner[U.prog].stop();
  Object.assign(W, { showing: b.dataset.do, done: null });
  drawSolve(byLc[R.lc]);
  $("solve").scrollIntoView({ block: "start" });
  if (W.showing) $("s-run").click(); else $("s-code").focus({ preventScroll: true });
});

function pickMark(e) {
  const el = e.target.closest("[data-id]");
  if (!el || (e.type === "keydown" && e.key !== "Enter" && e.key !== " ")) return;
  e.preventDefault();
  R.sel = { id: el.dataset.id, cut: +el.dataset.cut };
  const box = e.currentTarget;
  drawReader();
  box.querySelector(`[data-id="${R.sel.id}"][data-cut="${R.sel.cut}"]`)?.focus({ preventScroll: true });
}
for (const box of ["sheet", "looks"]) { $(box).addEventListener("click", pickMark); }
$("sheet").addEventListener("keydown", pickMark);
$("problem").addEventListener("change", (e) => { R.lc = +e.target.value; R.sel = null; store.set("lc", R.lc); drawReader(); });
$("pair").addEventListener("click", () => { R.lc = pairOf(R.lc); R.sel = null; store.set("lc", R.lc); drawReader(); });
$("own").addEventListener("click", () => { R.ownOn = !R.ownOn; R.sel = null; drawReader(); if (R.ownOn) $("owntext").focus(); });
$("owntext").value = R.own;
$("owntext").addEventListener("input", (e) => { R.own = e.target.value; store.set("own", R.own); drawReader(); });
$("verdict").addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) location.hash = "p-" + b.dataset.p; });
$("why").addEventListener("click", (e) => { const a = e.target.closest("[data-run]"); if (a) B.next = +a.dataset.run; });

/* ---------- patterns ---------- */
const B = { p: "window", run: 0, next: 0, f: 0, timer: 0 };   // next: the run to open with the next pattern
const fams = D.families;
const drawBoard = () => { $("board").innerHTML = fams.map((f) => `<div class="fam ${INK[f]}"><h3>${esc(X.families[f].name)}</h3>${Object.keys(P).filter((p) => P[p].family === f)
  .map((p) => `<button class="tile" data-p="${p}" data-to="${esc(txt("patterns.here"))}">${pic(p)}<span>${esc(pname(p))}</span></button>`).join("")}</div>`).join("")
  + `<svg class="wires" aria-hidden="true"><defs><marker id="tip1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1 9 5 1 9" style="fill:none;stroke:var(--ink);stroke-width:2"/></marker></defs><g></g></svg>`; };
$("board").addEventListener("click", (e) => { const t = e.target.closest("[data-p]"); if (t) { location.hash = "p-" + t.dataset.p; } });

function wires() {
  const board = $("board"), box = board.getBoundingClientRect();
  if (!box.width) return;
  const rect = (p) => { const r = board.querySelector(`[data-p="${p}"]`).getBoundingClientRect(); return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, w: r.width / 2, h: r.height / 2 }; };
  const edge = (c, t) => { const dx = t.x - c.x, dy = t.y - c.y, k = Math.min(Math.abs(dx) > 0.5 ? c.w / Math.abs(dx) : 9, Math.abs(dy) > 0.5 ? c.h / Math.abs(dy) : 9); return [c.x + dx * k, c.y + dy * k]; };
  const targets = new Set();
  const lines = D.anti.filter((a) => a.from === B.p && a.to !== a.from).map((a) => {
    targets.add(a.to);
    const s = rect(a.from), t = rect(a.to), [x1, y1] = edge(s, t), [x2, y2] = edge(t, s);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, bend = 0.12;
    return `<path marker-end="url(#tip1)" d="M${x1} ${y1} Q${mx - (y2 - y1) * bend} ${my + (x2 - x1) * bend} ${x2} ${y2}"/>`;
  });
  board.querySelector(".wires g").innerHTML = lines.join("");
  for (const t of board.querySelectorAll(".tile")) {
    t.classList.toggle("on", t.dataset.p === B.p);
    t.classList.toggle("to", targets.has(t.dataset.p));
    t.setAttribute("aria-pressed", t.dataset.p === B.p);
  }
}
const ro = new ResizeObserver(() => { wires(); curve(); });
ro.observe($("board"));

function familyTable(pattern) {
  const p = serves[pattern];
  if (!p) return "";
  const knobs = Object.keys(D.engines[p].knobs), rows = Object.entries(D.recipes).filter(([, r]) => r.engine === p);
  return `<h3 style="margin-top:36px">${esc(txt("recipe.family"))}</h3><div class="scroll"><table class="family"><tr><th>${esc(txt("recipe.problem"))}</th>${knobs.map((k) => `<th>${esc(kname(p, k))}</th>`).join("")}</tr>${rows.map(([n, r]) =>
    `<tr><td><a href="#lc-${n}"><b>${n}</b>. ${esc(byLc[n].title)}</a></td>${knobs.map((k) => `<td>${esc(kvalue(p, k, r.knobs[k], r.names))}</td>`).join("")}</tr>`).join("")}</table></div>`;
}
function drawPattern() {
  const p = B.p, x = X.patterns[p], c = ink(p);
  const voters = Object.keys(M).filter((k) => V.votes[k]?.[p]).sort((a, b) => V.votes[b][p] - V.votes[a][p]);
  const out = D.anti.filter((a) => a.from === p), into = D.anti.filter((a) => a.to === p && a.from !== p);
  const move = (a) => { const e = E.anti[a.id]; return e.n < 4 ? `<span class="soft">${esc(txt("patterns.theory", { n: e.n }))}</span>` : `${esc(pname(a.from))}: ${pct(e.from[0])} → ${pct(e.from[1])}` + (a.from === a.to ? "" : `<br>${esc(pname(a.to))}: ${pct(e.to[0])} → <b>${pct(e.to[1])}</b>`); };
  $("detail").className = "wrap band " + c;
  $("detail").innerHTML = `<div class="detail">
    <div><h2 id="ptitle">${esc(x.name)}</h2><p style="margin-top:6px">${esc(x.gist)}.</p>
      <p class="inv"><span>${esc(x.invariant)}</span></p>
      <dl><div><dt>${esc(txt("patterns.check"))}</dt><dd>${esc(x.check)}</dd></div>
      <div><dt>${esc(txt("patterns.knobs"))}</dt><dd><ul>${(D.engines[p] ? Object.entries(D.engines[p].knobs).map(([k, values]) => `${kname(p, k)}: ${Object.keys(values).map((v) => kvalue(p, k, v)).join("; ")}`) : x.knobs).map((k) => `<li>${esc(k)}</li>`).join("")}</ul></dd></div></dl></div>
    <div class="player ${c}" id="player"></div></div>${familyTable(p)}
    <div class="two" style="margin-top:36px"><div><h3>${esc(txt("patterns.voters"))}</h3><div class="rows" style="margin-top:12px">${voters.map((k) => `<div class="row"><div><span class="chip ${c}">${esc(mname(k))} +${V.votes[k][p]}</span><p class="small" style="margin-top:6px">${esc(X.markers[k].why)}</p></div><div class="bars">${V.seen[k].share[p] != null ? bar(txt("patterns.with"), V.seen[k].share[p], "", c) + bar(txt("why.all"), V.base[p], "base") : `<span class="small soft">${esc(txt("patterns.byhand"))}</span>`}</div></div>`).join("")}</div></div>
    <div><div class="codehead" style="margin-top:0"><h3>${esc(txt("patterns.skeleton"))}</h3><span class="tools">${progPick()}<button class="btn flat" id="copy">${esc(txt("patterns.copy"))}</button></span></div><pre id="code">${esc(code(p))}</pre>
      <h3 style="margin-top:24px">${esc(txt("patterns.problems"))}</h3><div class="lcs">${P[p].lc.map((n) => `<a class="btn flat" href="${byLc[n] ? "#lc-" + n : lc(n)}" title="${esc(D.links[n])}">${n}</a>`).join("")}</div></div></div>
    <div style="margin-top:36px"><h3>${esc(out.length ? txt("patterns.breaks") : txt("patterns.nobreaks"))}</h3><div class="rows" style="margin-top:12px">${out.map((a) => `<div class="row"><div><span class="chip cut">${esc(aname(a.id))}</span> ${a.from === a.to ? "" : `→ <a href="#p-${a.to}"><b>${esc(pname(a.to))}</b></a>`}<p style="margin-top:8px">${esc(X.antimarkers[a.id].broken)} ${esc(X.antimarkers[a.id].fix)}</p></div><p class="small">${move(a)}</p></div>`).join("")}</div>
    ${into.length ? `<p style="margin-top:18px">${esc(txt("patterns.into"))} ${into.map((a) => `<a href="#p-${a.from}">${esc(pname(a.from))}</a> (${esc(txt("curve.quote", { name: aname(a.id) }))})`).join(", ")}.</p>` : ""}</div>`;
  $("copy").addEventListener("click", (e) => navigator.clipboard.writeText(code(p)).then(() => { e.target.textContent = txt("patterns.copied"); }, () => { e.target.textContent = txt("patterns.nocopy"); }));
  B.run = B.next;
  B.next = 0;
  B.f = 0;
  stop();
  drawPlayer();
  wires();
}

/* ---------- player ---------- */
// A message of a run is [key, args], its words are in lang/*/runs.toml. Node names are translated too.
const label = (run, v) => String(v).replace(/[a-z]+/g, (w) => X.runs[run.text].names?.[w] ?? w);
const tell = (run, v) => (Array.isArray(v) ? fill(X.runs[run.text][v[0]], v[1], (a) => tell(run, a)) : label(run, v));
const cell = (v, cls, under = "") => `<div class="cell ${cls}">${num(v)}${under ? `<em>${under}</em>` : ""}</div>`;
const VIEW = {
  row(run, f) {
    const cells = f.cells || run.cells, w = f.win || [1, 0];
    const at = (i) => Object.entries(f.ptr || {}).filter(([, v]) => v === i).map(([k]) => k).join("\n");
    return `<div class="cells${String(cells[0]).length > 3 ? " wide" : ""}">${cells.map((v, i) => cell(v, [i >= w[0] && i <= w[1] && "win", f.out?.includes(i) && "out", f.hot?.includes(i) && "hot"].filter(Boolean).join(" "), at(i))).join("")}</div>`;
  },
  lines(run, f) {
    const s = 100 / run.span, at = (a, b, cls, t) => `<div class="lane"><i class="${cls}" style="left:${a * s}%;width:${(b - a) * s}%">${t}</i></div>`;
    return `<div class="lanes">${run.lines.map(([a, b, c], i) => at(a, b, i === f.on ? "on" : "", c ? esc(txt("player.price", { n: c })) : `${a} – ${b}`)).join("")}<hr>${f.kept.map(([a, b]) => at(a, b, "kept", `${a} – ${b}`)).join("")}</div>`;
  },
  grid(run, f) {
    const g = f.grid || run.grid, has = (list, r, c) => (list || []).find((x) => x[0] === r && x[1] === c);
    return `<div class="gridv" style="grid-template-columns:repeat(${g[0].length},minmax(0,1fr))">${g.map((row, r) => row.map((v, c) => {
      const seen = has(f.seen, r, c), hot = has(f.hot, r, c);
      const label = run.life ? (v ? "■" : "") : v === "#" ? "" : v === "." ? (seen ? seen[2] : "") : v;
      return cell(label, (v === "#" ? "wall " : "") + (hot ? "hot" : seen ? "was" : ""));
    }).join("")).join("")}</div>`;
  },
  graph(run, f) {
    const xy = (n) => [run.nodes[n][0] * 3.2, run.nodes[n][1] * 2.2];
    const onPath = (a, b) => (f.path || []).some((n, i, l) => i && ((l[i - 1] === a && n === b) || (l[i - 1] === b && n === a)));
    const long = Object.keys(run.nodes).some((n) => label(run, n).length > 3);
    const rx = long ? 34 : 18;
    return `<svg class="graph" viewBox="0 0 320 226"><defs><marker id="tip2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1 9 5 1 9" style="fill:none;stroke:var(--soft);stroke-width:2"/></marker></defs>${run.edges.map(([a, b, w]) => {
      const [x1, y1] = xy(a), [x2, y2] = xy(b), d = Math.hypot(x2 - x1, y2 - y1), k = run.directed ? (Math.abs(x2 - x1) / d > 0.6 ? rx + 3 : 21) / d : 0;
      return `<line class="${onPath(a, b) ? "p" : ""}" x1="${x1}" y1="${y1}" x2="${x2 - (x2 - x1) * k}" y2="${y2 - (y2 - y1) * k}" ${run.directed ? 'marker-end="url(#tip2)"' : ""}/>${w ? `<text class="w" x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2}">${w}</text>` : ""}`;
    }).join("")}${Object.keys(run.nodes).map((n) => {
      const [x, y] = xy(n), cls = n === f.on ? "on" : f.done?.includes(n) ? "done" : f.wait?.includes(n) ? "wait" : "";
      return `<rect class="n ${cls}" x="${x - rx}" y="${y - 17}" width="${2 * rx}" height="34" rx="${long ? 8 : 17}"/><text x="${x}" y="${y}">${esc(label(run, n))}</text>`;
    }).join("")}</svg>`;
  },
};
function drawPlayer() {
  const runs = D.runs[B.p], run = runs[B.run], f = run.frames[B.f], last = B.f === run.frames.length - 1;
  const box = $("player");
  if (!box.firstChild) {
    box.innerHTML = `<div class="tabs" role="tablist">${runs.map((r, i) => `<button role="tab" data-r="${i}" class="${r.anti ? "bad" : ""}">${esc(r.anti ? txt("player.breaking", { name: aname(r.anti) }) : txt("player.works"))}</button>`).join("")}</div>
      <div class="stage"></div><p class="say" aria-live="polite"></p><div class="state"></div>
      <div class="ctl"><button class="btn" data-go="-1" aria-label="${esc(txt("player.back"))}">←</button><button class="btn main" data-go="play"></button><button class="btn" data-go="1" aria-label="${esc(txt("player.forward"))}">→</button><input type="range" min="0" id="scrub" aria-label="${esc(txt("player.step"))}"></div>`;
    box.addEventListener("click", (e) => {
      const t = e.target.closest("[data-r]"), g = e.target.closest("[data-go]");
      if (t) { stop(); B.run = +t.dataset.r; B.f = 0; drawPlayer(); }
      if (g && g.dataset.go === "play") { B.timer ? stop() : play(); drawPlayer(); }
      else if (g) { stop(); B.f += +g.dataset.go; drawPlayer(); }
    });
    $("scrub").addEventListener("input", (e) => { stop(); B.f = +e.target.value; drawPlayer(); });
  }
  for (const t of box.querySelectorAll("[data-r]")) t.setAttribute("aria-selected", +t.dataset.r === B.run);
  box.querySelector(".stage").className = "stage" + (run.anti ? " bad" : "");
  box.querySelector(".stage").innerHTML = `<h3>${num(tell(run, run.title))}</h3>${VIEW[run.view](run, f)}`
    + (f.mem ? `<div class="mem"><small>${num(X.runs[run.text].mem)}</small>${f.mem.map((m) => `<span>${num(label(run, m))}</span>`).join("")}</div>` : "");
  box.querySelector(".say").innerHTML = num(f.say.map((s) => tell(run, s)).join(" "));
  const st = box.querySelector(".state");
  st.className = "state " + (f.ok ? "ok" : "no");
  st.innerHTML = `<span>${num([f.ok ? txt("player.ok") : txt("player.broken"),
    ...(last ? [run.anti ? txt("player.wrong", { got: tell(run, run.got), want: tell(run, run.want) }) : txt("player.answer", { got: tell(run, run.got) })] : [])].join(". "))}</span>`;
  const [back, pl, fwd] = box.querySelectorAll("[data-go]");
  back.disabled = B.f === 0; fwd.disabled = last; pl.disabled = run.frames.length === 1;
  pl.textContent = B.timer ? txt("player.pause") : last ? txt("player.again") : txt("player.play");
  $("scrub").max = run.frames.length - 1;
  $("scrub").value = B.f;
}
function stop() { clearInterval(B.timer); B.timer = 0; }
function play() {
  const n = D.runs[B.p][B.run].frames.length;
  if (B.f === n - 1) B.f = 0;
  B.timer = setInterval(() => { if (B.f >= n - 1) stop(); else B.f++; if (B.f >= n - 1) stop(); drawPlayer(); }, 1900);
}

/* ---------- trainer ---------- */
const T = { lc: 0, picked: "", hint: false, log: store.get("train", { done: {}, right: 0, total: 0, streak: 0, best: 0, mix: {} }) };
function nextTask() {
  const order = D.problems.filter((p) => p.lc !== T.lc);
  const few = Math.min(...order.map((p) => T.log.done[p.lc] || 0));
  const pool = order.filter((p) => (T.log.done[p.lc] || 0) === few);
  T.lc = pool[Math.floor(Math.random() * pool.length)].lc;
  T.picked = ""; T.hint = false;
  drawTrainer();
}
function drawTrainer() {
  const p = byLc[T.lc], res = detect(p.text), done = !!T.picked, L = T.log;
  const good = T.picked === p.main, fair = p.also.includes(T.picked);
  $("t-left").innerHTML = `<div class="sheet">${done || T.hint ? paint(p.text, res, { bare: !done }) : esc(p.text)}</div>`
    + (done ? `<div class="note"><p><b>${esc(good ? txt("train.right", { name: pname(p.main) }) : fair ? txt("train.fair", { name: pname(p.main) }) : txt("train.wrong", { name: pname(p.main) }))}</b> ${num(X.problems[p.lc])}</p><p style="margin-top:8px"><a href="${lc(p.lc)}">${p.lc}. ${esc(p.title)}</a></p></div>
      <p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn main" id="t-next">${esc(txt("train.next"))}</button><a class="btn" href="#solve-${p.lc}">${esc(txt("train.solve"))}</a><a class="btn" href="#p-${p.main}">${esc(txt("train.study"))}</a></p>`
      : `<p style="margin-top:10px"><button class="btn" id="t-hint" ${T.hint ? "disabled" : ""}>${esc(T.hint ? txt("train.hinted") : txt("train.hint"))}</button></p>`);
  const mix = Object.entries(L.mix).sort((a, b) => b[1] - a[1])[0];
  $("t-right").innerHTML = `<div class="pick">${fams.map((f) => `<div class="${INK[f]}"><h3>${esc(X.families[f].name)}</h3>${Object.keys(P).filter((k) => P[k].family === f).map((k) => `<button class="opt ${done ? (k === p.main ? "right" : p.also.includes(k) ? "fair" : k === T.picked ? "wrong" : "") : ""}" data-k="${k}" ${done ? "disabled" : ""}>${esc(pname(k))}</button>`).join("")}</div>`).join("")}</div>
    <div class="tally" style="margin-top:24px"><div><b>${L.right} / ${L.total}</b><span class="small soft">${esc(txt("train.known"))}</span></div><div><b>${L.streak}</b><span class="small soft">${esc(txt("train.streak"))}</span></div><div><b>${L.best}</b><span class="small soft">${esc(txt("train.best"))}</span></div></div>`
    + (mix && mix[1] > 1 ? `<p style="margin-top:14px">${esc(txt("train.mix", { a: pname(mix[0].split(">")[0]), b: pname(mix[0].split(">")[1]) }))}</p>` : "");
  $("t-next")?.addEventListener("click", nextTask);
  $("t-hint")?.addEventListener("click", () => { T.hint = true; drawTrainer(); });
}
$("t-right").addEventListener("click", (e) => {
  const b = e.target.closest("[data-k]");
  if (!b || T.picked) return;
  const p = byLc[T.lc], L = T.log, ok = b.dataset.k === p.main || p.also.includes(b.dataset.k);
  T.picked = b.dataset.k;
  L.total++; L.right += ok; L.streak = ok ? L.streak + 1 : 0; L.best = Math.max(L.best, L.streak);
  L.done[p.lc] = (L.done[p.lc] || 0) + 1;
  if (!ok) { const k = p.main + ">" + T.picked; L.mix[k] = (L.mix[k] || 0) + 1; }
  store.set("train", L);
  drawTrainer();
  $("t-next").focus({ preventScroll: true });
});

/* ---------- how it works ---------- */
const full = E.score, curveAll = E.curve, enough = curveAll.findIndex((c) => c.hold[1] >= full[1]);
function drawHow() {
  const all = Object.keys(M).length;
  $("pens").src = src("pens");
  $("algo").textContent = D.algo;
  $("figs").innerHTML = `<div><b>${pct(full[1])}</b>${esc(txt("how.three"))}</div><div><b>${pct(full[0])}</b>${esc(txt("how.first"))}</div>`;
  $("figsnote").textContent = txt("how.tested", { n: E.unseen, three: pct(E.guess[1]), first: pct(E.guess[0]) });
  $("curvetitle").textContent = txt("curve.title", { n: enough, all });
  $("curvenote").textContent = txt("curve.note", { list: curveAll.slice(1, 11).map((c) => txt("curve.quote", { name: mname(c.key) })) });
  $("curvetable").innerHTML = `<tr><th>${esc(txt("curve.step"))}</th><th align="left">${esc(txt("curve.marker"))}</th><th>${esc(txt("curve.first"))}</th><th>${esc(txt("curve.three"))}</th></tr>`
    + curveAll.map((c, i) => `<tr><td>${i}</td><td>${esc(c.key ? mname(c.key) : txt("curve.habit"))}</td><td>${pct(c.hold[0])}</td><td>${pct(c.hold[1])}</td></tr>`).join("");
  drawSlopes();
  $("forms").innerHTML = `<table class="family"><tr><th>${esc(txt("form.name"))}</th><th>${esc(txt("form.when"))}</th><th>${esc(txt("form.gives"))}</th><th>${esc(txt("form.accuracy"))}</th></tr>${Object.keys(D.shapes).map((n) => {
    const s = E.shapes.unseen[n];
    return `<tr><td><b>${esc(X.shapes[n].name)}</b></td><td>${esc(X.shapes[n].when)}</td><td>${esc(X.shapes[n].gives)}</td><td>${esc(s ? txt("form.score", { found: s[0], right: s[1], tag: D.shapes[n].tag }) : txt("form.untagged"))}</td></tr>`;
  }).join("")}</table>`;
  $("fams").innerHTML = fams.map((f) => `<div class="${INK[f]}">${pic(f)}<h3>${esc(X.families[f].name)}</h3><p>${esc(X.families[f].idea)}</p><p class="soft">${esc(X.families[f].differ)}</p><pre>${esc(code(f))}</pre></div>`).join("");
  $("fold").textContent = code("fold");
  $("forktitle").textContent = txt("fork.title", { n: zero, all: sol.length });
  $("strip").innerHTML = sol.map((r, i) => `${i === zero ? '<span class="gap"></span>' : ""}<a class="${r.n ? "" : "zero"}" href="${lc(r.lc)}" title="${esc(txt("fork.count", { name: D.links[r.lc], count: r.n }))}">${r.lc}</a>`).join("");
  const ad = E.anti_rows.dev, au = E.anti_rows.unseen;
  $("limits").innerHTML = [
    txt("limits.anti", { n: ad.with[0], all: ad.n, before: ad.without[0], unseen: au.with[0], unseenall: au.n, unseenbefore: au.without[0] }),
    txt("limits.peeked", { first: pct(full[0]), three: pct(full[1]) }),
    txt("limits.tags"), txt("limits.bylabel"), txt("limits.retold"), txt("limits.knobs", knobNumbers()), txt("limits.engines", engineNumbers()), txt("limits.ladder"), txt("limits.english"),
  ].map((s) => `<li>${esc(s)}</li>`).join("");
  $("foot").textContent = txt("foot.base", {
    patterns: txt("foot.patterns", { n: Object.keys(P).length }), markers: txt("foot.markers", { n: all }),
    anti: txt("foot.anti", { n: D.anti.length }), problems: txt("foot.problems", { n: D.problems.length }), trained: E.trained,
  }) + " " + X.sets[U.art].credit;
}
function knobNumbers() {                                      // the number of passes is left out: it is almost always the usual one
  const { passes, ...rest } = E.knobs.unseen, sum = (cell) => Object.values(rest).reduce((s, k) => s + k[cell], 0);
  return { n: Object.values(passes).reduce((s, v) => s + v, 0), right: sum("right"), wrong: sum("wrong"), silent: sum("silent"), no: sum("hush") + sum("false"), false: sum("false") };
}
function engineNumbers() {
  const { window: _, ...others } = E.engines, all = Object.values(others), cells = all.flatMap((e) => Object.values(e.unseen));
  const sum = (cell) => cells.reduce((s, k) => s + k[cell], 0), whole = (i) => all.reduce((s, e) => s + e.whole[i], 0);
  return { whole: whole(0), all: whole(1), right: sum("right"), wrong: sum("wrong"), silent: sum("silent"), false: sum("false") };
}
function curve() {
  const svg = $("curve"), w = svg.clientWidth, h = 340;
  if (!w) return;
  const n = curveAll.length - 1, l = 40, r = 16, t = 14, b = 44;
  const X = (i) => l + (i / n) * (w - l - r), Y = (v) => t + (1 - v) * (h - t - b);
  const line = (k) => curveAll.map((c, i) => `${i ? "L" : "M"}${X(i)} ${Y(c.hold[k])}`).join("");
  const pts = (k, c) => curveAll.map((q, i) => `<circle cx="${X(i)}" cy="${Y(q.hold[k])}" r="5" style="fill:${c};stroke:var(--ink);stroke-width:1.5"/>`).join("");
  svg.innerHTML = [0, .25, .5, .75, 1].map((v) => `<line class="g" x1="${l}" x2="${w - r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="dim" x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join("")
    + `<line x1="${X(enough)}" x2="${X(enough)}" y1="${Y(1)}" y2="${Y(0)}" style="stroke:var(--ink);stroke-dasharray:4 4"/><text x="${X(enough) - 8}" y="${Y(.93)}" text-anchor="end">${esc(txt("curve.enough"))}</text>`
    + `<path d="${line(1)}" style="fill:none;stroke:var(--ink);stroke-width:2"/><path d="${line(0)}" style="fill:none;stroke:var(--ink);stroke-width:2"/>${pts(1, "var(--memory)")}${pts(0, "var(--traverse)")}`
    + `<text class="lb" x="${X(2)}" y="${Y(curveAll[w < 600 ? 10 : 3].hold[1]) - 14}">${esc(txt("curve.linethree"))}</text><text class="lb" x="${X(2)}" y="${Y(curveAll[2].hold[0]) + 26}">${esc(txt("curve.linefirst"))}</text>`
    + [0, 5, 10, 15, 20].filter((i) => i <= n).map((i) => `<text class="dim" x="${X(i)}" y="${h - 22}" text-anchor="middle">${i}</text>`).join("")
    + `<text class="dim" x="${w - r}" y="${h - 4}" text-anchor="end">${esc(txt("curve.axis"))}</text>`
    + curveAll.map((c, i) => `<rect data-i="${i}" x="${X(i - .5)}" y="0" width="${(w - l - r) / n}" height="${h - b}" fill="transparent"/>`).join("");
}
const tip = $("tip");
$("curve").addEventListener("pointermove", (e) => {
  const i = e.target.dataset?.i;
  if (i == null) { tip.style.display = "none"; return; }
  const c = curveAll[i];
  tip.textContent = txt("curve.tip", { step: i, name: c.key ? mname(c.key) : txt("curve.habit"), three: pct(c.hold[1]), first: pct(c.hold[0]) });
  tip.style.cssText = `display:block;left:${Math.min(e.clientX + 14, innerWidth - 270)}px;top:${e.clientY - 60}px`;
});
$("curve").addEventListener("pointerleave", () => { tip.style.display = "none"; });

const firm = D.anti.filter((a) => a.from !== a.to && E.anti[a.id].n >= 8).sort((a, b) => (E.anti[b.id].to[1] - E.anti[b.id].to[0]) - (E.anti[a.id].to[1] - E.anti[a.id].to[0]));
const track = (p, [a, b]) => `<div class="${ink(p)}"><div class="small">${esc(pname(p))} ${pct(a)} → <b>${pct(b)}</b></div><div class="track"><u style="left:${Math.min(a, b) * 100}%;width:${Math.abs(b - a) * 100}%"></u><i style="left:${a * 100}%"></i><i class="af" style="left:${b * 100}%"></i></div></div>`;
function drawSlopes() {
  $("slopes").innerHTML = firm.map((a) => `<div class="slope"><div><span class="chip cut">${esc(aname(a.id))}</span><span class="small soft" style="white-space:nowrap">&ensp;${esc(txt("slopes.count", { n: E.anti[a.id].n }))}</span></div>${track(a.from, E.anti[a.id].from)}${track(a.to, E.anti[a.id].to)}</div>`).join("");
  const stays = firm.filter((a) => E.anti[a.id].from[1] >= E.anti[a.id].from[0]).map((a) => txt("curve.quote", { name: aname(a.id) }));
  $("slopenote").textContent = [txt("slopes.note", { n: D.anti.length - firm.length }),
    ...(stays.length ? [txt("slopes.stays", { list: new Intl.ListFormat(U.lang).format(stays) })] : [])].join(" ");
}
const sol = Object.values(D.branches).map((r) => ({ ...r, n: r.forks + r.whiles })).sort((a, b) => a.n - b.n || a.lc - b.lc);
const zero = sol.filter((r) => !r.n).length;

/* ---------- write a solution and run it ---------- */
const W = { lc: 0, showing: "", stage: "", done: null, runner: {} };
function stub(lc) {
  const s = D.tests[lc], kit = D.code[U.prog], form = kit.stub;
  const write = (shape, name, list, gives) => { const call = written(name, list, gives, kit); return fill(shape, { ...call, more: call.args && ", " + call.args }); };
  if (!s.class) return write(form.function, s.name, s.args, s.gives === "first" ? "" : s.gives);
  return write(form.class, s.class, s.args) + s.methods.map((m) => {
    const [, name, args, gives] = m.match(/(\w+)\((.*)\)(?: -> (.+))?/);
    return write(form.method, name, args ? args.split(", ") : [], gives);
  }).join("") + (form.end ?? "");
}
// The tests of a class call its methods by name. A reader's own tests may have been saved in another code language.
const spellCalls = (text, { methods = [] }) => methods.map((m) => m.split("(")[0]).reduce((t, name) =>
  t.replaceAll(`"${camel(name)}"`, `"${name}"`).replaceAll(`"${name}"`, `"${spell(name, D.code[U.prog])}"`), text);
const draftKey = () => `draft.${U.prog}.${W.lc}`;
const readCases = (text) => text.split("\n").map((line, i) => ({ line: i + 1, text: line.trim() })).filter((l) => l.text).map((l) => {
  const cut = l.text.lastIndexOf("->");
  try {
    const args = JSON.parse(cut < 0 ? l.text : l.text.slice(0, cut));
    if (!Array.isArray(args)) throw 0;
    const want = cut < 0 ? "" : l.text.slice(cut + 2).trim();
    return want ? { args, want: JSON.parse(want) } : { args };
  } catch { return { bad: l }; }
});
function glued(lc) {                                          // the code of a recipe, ready to run
  const r = D.recipes[lc];
  return assemble(D.code[U.prog].engines[r.engine], r.knobs, namesFor(D.engines[r.engine], r, D.tests[lc], D.code[U.prog])).map(([line]) => line + "\n").join("");
}
function drawSolve(prob) {
  const box = $("solve"), kit = D.code[U.prog], answer = prob && kit.solutions[prob.lc];
  W.words = U.lang + U.prog;
  if (W.lc !== (prob?.lc ?? 0)) {
    if (W.stage) W.runner[U.prog].stop();
    Object.assign(W, { lc: prob?.lc ?? 0, showing: "", done: null });
  }
  box.hidden = !answer;
  if (!answer) return;
  const engine = ENGINES[kit.engine], tests = D.tests[prob.lc], hint = X.inputs[prob.lc];
  box.innerHTML = `<h2>${esc(txt("solve.title"))}</h2>${hint ? `<p style="margin-top:8px;max-width:46em">${num(hint)}</p>` : ""}
    <div class="solve"><div>
      <div class="codehead" style="margin-top:0"><h3>${esc(txt("solve.code"))}</h3><span class="tools">${progPick()}<button class="btn flat" id="s-show"></button><button class="btn flat" id="s-reset">${esc(txt("solve.reset"))}</button></span></div>
      <textarea id="s-code" class="codebox" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(txt("solve.editor"))}"></textarea>
    </div><div>
      <div class="codehead" style="margin-top:0"><h3>${esc(txt("solve.tests"))}</h3></div>
      <textarea id="s-tests" class="codebox tests" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${esc(txt("solve.tests"))}" aria-describedby="s-help"></textarea>
      <p class="small soft" id="s-help" style="margin-top:6px">${esc(txt("solve.testhelp"))}</p>
    </div></div>
    ${engine ? `<div class="tools" style="margin-top:14px"><button class="btn main" id="s-run"></button><span id="s-state" role="status"></span></div>
    <p class="small soft" style="margin-top:8px">${esc(txt("solve.private", { name: kit.name, size: engine.size.toLocaleString(U.lang) }))}</p>` : ""}
    <div id="s-rows"></div>`;
  const editor = $("s-code"), own = $("s-tests");
  const own0 = readCases(tests.cases).map((c) => js(c.args)), climb = D.ladder[prob.lc].steps.filter((s) => !own0.includes(js(s.args)));
  const ready = spellCalls([...climb.map((s) => `${js(s.args)} -> ${js(s.want)}`), tests.cases.trim()].join("\n"), tests);
  own.value = spellCalls(store.get("tests." + prob.lc, ""), tests) || ready;
  const fit = (el) => { el.style.height = "auto"; el.style.height = el.scrollHeight + 4 + "px"; };
  const load = () => {
    editor.value = W.showing === "recipe" ? glued(prob.lc) : W.showing ? answer.trim() + "\n" : store.get(draftKey(), "") || stub(prob.lc);
    editor.readOnly = W.showing;
    $("s-show").textContent = W.showing ? txt("solve.hide") : txt("solve.show");
    $("s-reset").hidden = W.showing;
    fit(editor); fit(own);
  };
  load();
  editor.addEventListener("input", () => { store.set(draftKey(), editor.value); fit(editor); });
  editor.addEventListener("keydown", (e) => typing(e, editor, kit.indent));
  own.addEventListener("input", () => { store.set("tests." + prob.lc, own.value); fit(own); });
  $("s-show").addEventListener("click", () => { W.showing = W.showing ? "" : "answer"; W.done = null; load(); drawResult(); });
  $("s-reset").addEventListener("click", () => { store.set(draftKey(), ""); store.set("tests." + prob.lc, ""); own.value = ready; W.done = null; load(); drawResult(); });
  $("s-run")?.addEventListener("click", () => runSolution(tests, answer));
  drawResult();
}
function typing(e, el, size) {
  const free = el.dataset.free;
  delete el.dataset.free;
  if (e.key === "Escape") el.dataset.free = 1;                  // Esc, then Tab leaves the field
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $("s-run")?.click(); return; }
  if (el.readOnly || e.isComposing) return;
  const { value, selectionStart: a, selectionEnd: b } = el, from = value.lastIndexOf("\n", a - 1) + 1, pad = " ".repeat(size);
  const put = (text, start, end) => { el.setSelectionRange(start, end); text ? document.execCommand("insertText", false, text) : start < end && document.execCommand("delete"); };
  if (e.key === "Tab" && !free) {
    e.preventDefault();
    const block = value.slice(from, b);
    if (e.shiftKey) {
      const less = block.replace(new RegExp(`^ {1,${size}}`, "gm"), ""), cut = block.length - less.length;
      if (cut) { put(less, from, b); el.setSelectionRange(a === b ? Math.max(from, a - cut) : from, b - cut); }
    } else if (a === b) put(pad, a, b);
    else { const more = block.replace(/^(?=.)/gm, pad); put(more, from, b); el.setSelectionRange(from, from + more.length); }
  }
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    const line = value.slice(from, a);
    put("\n" + line.match(/^ */)[0] + (/[:{([]\s*$/.test(line) ? pad : ""), a, b);
  }
}
async function runSolution(tests, answer) {
  const kit = D.code[U.prog], runner = (W.runner[U.prog] ??= makeRunner(kit.engine, kit.run));
  if (W.stage) return runner.stop();
  const cases = readCases($("s-tests").value), bad = cases.find((c) => c.bad), lc = W.lc;
  if (bad) { W.done = { bad: bad.bad }; return drawResult(); }
  W.done = null;
  const done = await runner.run($("s-code").value, tests, cases, answer, (stage) => { W.stage = stage; drawResult(); });
  W.stage = "";
  if (W.lc === lc) W.done = done.rows ? { rows: done.rows.map((r, i) => ({ ...r, args: cases[i].args })) } : done;
  drawResult();
}
function drawResult() {
  const run = $("s-run"), kit = D.code[U.prog], { done } = W;
  if (!run) return;
  run.textContent = W.stage ? txt("solve.stop") : txt("solve.run");
  const good = done?.rows?.filter((r) => r.ok).length, all = done?.rows?.length;
  $("s-state").textContent = W.stage === "loading" ? txt("solve.loading", { name: kit.name }) : W.stage ? txt("solve.running")
    : done?.error ? done.error
    : done?.bad ? txt("solve.badtest", { line: done.bad.line, text: done.bad.text })
    : done?.slow ? txt("solve.slow", { n: done.slow }) : done?.failed ? txt("solve.failed", { name: kit.name })
    : done?.rows ? (good === all ? txt("solve.all", { n: all }) : txt("solve.passed", { n: good, all })) : "";
  const line = (name, v) => `<dt>${esc(name)}</dt><dd>${esc(v)}</dd>`;
  $("s-rows").innerHTML = (done?.rows || []).map((r) => `<div class="result ${r.ok ? "ok" : "no"}"><b aria-label="${esc(r.ok ? txt("solve.good") : txt("solve.bad"))}">${r.ok ? "✓" : "✕"}</b><dl>${line(txt("solve.input"), js(r.args).slice(1, -1))}${
    "want" in r ? line(txt("solve.want"), js(r.want)) : ""}${"got" in r && !r.ok ? line(txt("solve.got"), js(r.got)) : ""}${
    r.error ? line(txt("solve.error"), r.error) : ""}${r.printed ? line(txt("solve.printed"), r.printed) : ""}</dl></div>`).join("");
}

/* ---------- one screen: a word of the statement and its line of code ---------- */
const SWAPS = Object.fromEntries(D.swaps.map((s) => [s.id, s]));
const ONE = Object.keys(D.engines).flatMap((e) => [...new Set(D.swaps.map((s) => s.lc))].filter((n) => D.recipes[n].engine === e).sort((a, b) => a - b));
const O = { lc: known(ONE, store.get("one", 0), 209), swap: "", on: null, stage: "", done: null, runner: {}, got: {}, last: "", open: false };
const bends = (swap) => !!(swap.knobs || swap.names);                       // the code follows the word, otherwise it breaks
const overlap = (x, y) => x.a < y.b && y.a < x.b;
// The edits of a swap as places: where they stand in the old text, and where in the new one.
function editsOf(swap, text) {
  let shift = 0;
  return swap.edits.map(([old, now]) => ({ a: text.indexOf(old), old, now })).sort((x, y) => x.a - y.a)
    .map((e) => { const at = e.a + shift; shift += e.now.length - e.old.length; return { ...e, b: e.a + e.old.length, at, to: at + e.now.length }; });
}
const swapText = (swap, text) => editsOf(swap, text).reduceRight((t, e) => t.slice(0, e.a) + e.now + t.slice(e.b), text);
const anew = (r, swap) => (bends(swap) ? { ...r, knobs: { ...r.knobs, ...swap.knobs }, names: { ...r.names, ...swap.names }, gives: swap.gives } : r);
const codeOf = (r) => assemble(D.code[U.prog].engines[r.engine], r.knobs, namesFor(D.engines[r.engine], r, r.gives ? { ...D.tests[O.lc], gives: r.gives } : D.tests[O.lc], D.code[U.prog]));
// Who wrote a line. A knob in its usual position is the common code too.
function owners(r, all) {
  const own = all.filter((knob) => !D.engines[r.engine].knobs[knob][r.knobs[knob]].usual);
  return own.length ? own : ["shared"];
}

// Everything the screen shows now.
function screen() {
  const base = D.recipes[O.lc], swap = SWAPS[O.swap], own = D.swaps.filter((s) => s.lc === O.lc).sort((x, y) => bends(x) - bends(y)), from = byLc[O.lc].text;
  const r = swap ? anew(base, swap) : base, text = swap ? swapText(swap, from) : from, read = tune(text, D.engines[r.engine]);
  // Phrases that set a knob rightly. Where two of them overlap, the shorter one takes the words: "sum" inside "sum of at least".
  const said = Object.entries(read).filter(([k, g]) => g.at && g.value === r.knobs[k]).map(([k, g]) => ({ a: g.at[0][0], b: g.at[0][1], knob: k }));
  const cuts = [...new Set(said.flatMap((p) => [p.a, p.b]))].sort((x, y) => x - y), words = [];
  cuts.slice(1).forEach((b, i) => {
    const cover = said.filter((p) => p.a <= cuts[i] && b <= p.b), least = Math.min(...cover.map((p) => p.b - p.a));
    const part = text.slice(cuts[i], b), a = cuts[i] + part.length - part.trimStart().length;
    if (cover.length && /\w/.test(part)) words.push({ a, b: a + part.trim().length, knobs: cover.filter((p) => p.b - p.a === least).map((p) => p.knob) });
  });
  // Words no phrase knows: what the line rests on was linked by hand.
  for (const s of own) {
    if (!s.word) continue;
    const edit = swap === s && editsOf(s, from)[0], a = edit ? edit.at : text.indexOf(s.word), w = { a, b: edit ? edit.to : a + s.word.length, knobs: [s.holds], hand: true };
    if (a >= 0 && !words.some((x) => overlap(x, w))) words.push(w);
  }
  words.sort((x, y) => x.a - y.a);
  // A swap belongs to the words it changes. If none of them is marked, to the words of the same knob.
  const near = (s, w) => editsOf(s, from).some((e) => overlap(e, w));
  for (const w of words) w.swaps = swap ? [] : own.filter((s) => near(s, w) || (w.knobs.includes(s.holds || Object.keys(s.knobs)[0]) && !words.some((x) => near(s, x))));
  return { base, swap, own, r, text, read, words, fresh: swap ? editsOf(swap, from).map((e) => ({ a: e.at, b: e.to })) : [] };
}
// Lines of both codes side by side: "-" left, "+" came, "" stayed. A line that only moved sideways stayed.
function compare(was, now) {
  const same = (i, j) => was[i][0].trim() === now[j][0].trim(), best = Array.from({ length: was.length + 1 }, () => Array(now.length + 1).fill(0));
  for (let i = was.length - 1; i >= 0; i--) for (let j = now.length - 1; j >= 0; j--) best[i][j] = same(i, j) ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < was.length || j < now.length;) {
    if (i < was.length && j < now.length && same(i, j)) { out.push(["", ...now[j++]]); i++; }
    else if (i < was.length && (j === now.length || best[i + 1][j] >= best[i][j + 1])) out.push(["-", ...was[i++]]);
    else out.push(["+", ...now[j++]]);
  }
  return out;
}
function drawOne() {
  const s = screen(), { r, swap, text } = s, names = { ...D.engines[r.engine].names, ...r.names };
  const breaks = swap && s.r === s.base, on = (knob) => O.on && O.on.includes(knob);
  $("v-one").firstElementChild.className = `wrap one ${ink(r.engine)}`;
  // By number, not by family: the list must not give the pattern away.
  $("o-problem").innerHTML = ONE.slice().sort((a, b) => a - b).map((n) => `<option value="${n}"${n === O.lc ? " selected" : ""}>${n}. ${esc(byLc[n].title)}</option>`).join("");
  $("o-box").hidden = !O.open;
  drawCard(s);
  if (!O.open) { $("o-say").innerHTML = $("o-rest").innerHTML = ""; return; }
  let html = "", at = 0;
  // A changed word that gives no line still has to be seen.
  const marks = [...s.words, ...s.fresh.filter((f) => !s.words.some((w) => overlap(w, f))).map((f) => ({ ...f, knobs: [] }))].sort((x, y) => x.a - y.a);
  for (const w of marks) {
    const now = s.fresh.some((f) => overlap(f, w)), tag = w.knobs.length ? ` tabindex="0" role="button" data-a="${w.a}" data-knobs="${w.knobs.join(" ")}"` : "";
    html += esc(text.slice(at, w.a)) + `<mark class="w${now ? " new" : ""}${w.knobs.some(on) ? " on" : ""}"${tag}>${esc(text.slice(w.a, w.b))}</mark>`;
    at = w.b;
  }
  $("o-sheet").innerHTML = html + esc(text.slice(at));

  const code = codeOf(r), lines = swap && !breaks ? compare(codeOf(s.base), code) : code.map((l) => ["", ...l]);
  $("o-code").innerHTML = lines.map(([sign, line, , all]) => {
    const who = owners(sign === "-" ? s.base : r, all), bad = line && breaks && who.includes(swap.holds);
    return `<span class="ln${sign === "-" ? " gone" : line && (sign || who.some(on)) ? " on" : ""}${bad ? " bad" : ""}${who[0] === "shared" ? " quiet" : ""}${line ? "" : " gap"}"${sign === "-" || !line ? "" : ` tabindex="0" role="button" data-knobs="${who.join(" ")}"`}>${esc(line)}\n</span>`;
  }).join("");
  $("o-say").innerHTML = swap ? sayOf(s, breaks) : O.on ? "" : `<p>${esc(txt("one.start"))}</p>${buttons(s.own.slice(0, 1))}<p class="soft">${esc(txt("one.hint"))}</p>`;
  $("o-rest").innerHTML = (O.on || []).map((k) => `<p>${esc(reason(s, k, names))}</p>`).join("") + (O.on && !swap ? offer(s) : "") + (swap ? proofOf(s, breaks) + `<p><button class="btn" data-swap="">${esc(txt("one.back"))}</button></p>` : "");
  drawOneRun();
}
// Where a line came from. The screen never hides that no phrase gave it.
function reason(s, knob, names) {
  const words = s.words.filter((w) => w.hand && w.knobs.includes(knob)).map((w) => s.text.slice(w.a, w.b)).join(" … ");
  if (knob === "shared") return words ? txt("one.sharedby", { words, name: pname(s.r.engine) }) : txt("one.shared", { name: pname(s.r.engine) });
  const about = { words, knob: kname(s.r.engine, knob), value: kvalue(s.r.engine, knob, s.r.knobs[knob], names) };
  const got = s.read[knob]?.value === s.r.knobs[knob] ? s.read[knob] : null;
  if (got?.at) return txt("one.says", { ...about, words: s.text.slice(...got.at[0]) }) + (words ? " " + txt("one.also", about) : "");
  return words ? txt("one.byhand", about) : got?.how === "needs" ? txt("one.needs", about) : txt("one.silent", about);
}
// The other edits of a swap only repeat the first one in the limits.
const buttons = (list) => `<div class="swaps">${list.map((x) => `<button class="btn" data-swap="${x.id}"><span>${num(x.edits[0][0])} → <b>${num(x.edits[0][1])}</b></span></button>`).join("")}</div>`;
// A word offers its own replacements, or those of its lines when it has none.
function offer(s) {
  const list = (words) => s.own.filter((x) => words.some((w) => w.swaps.includes(x)));
  const mine = list(s.words.filter((w) => w.a === O.word)), all = mine.length ? mine : list(s.words.filter((w) => w.knobs.some((k) => O.on.includes(k))));
  return all.length ? `<h3>${esc(txt("one.replace"))}</h3>${buttons(all)}` : "";
}
const callOf = (args) => D.tests[O.lc].args.map((a, i) => `${a.split(":")[0]} = ${js(args[i])}`).join(", ");
function sayOf({ swap }, breaks) {
  return `<h3 class="${breaks ? "bad" : "good"}">${esc(breaks ? txt("one.broken") : txt("one.turned"))}</h3><p>${esc(X.swaps[swap.id])}</p>`;
}
const gave = (v) => (v === null ? esc(txt("one.nothing")) : num(js(v)));
function proofOf({ r, text, swap }, breaks) {
  // Only what the new word has changed: an antimarker that leads away from this family and was silent before.
  const before = detect(byLc[O.lc].text).fired, fired = breaks && Object.keys(detect(text).fired).filter((id) => !(id in before)).map((id) => ANTI[id]).find((a) => a.from === r.engine && a.to !== a.from);
  const row = (name, v) => `<div><dt>${esc(name)}</dt><dd>${gave(v)}</dd></div>`;
  return `<div class="proof"><p class="small soft">${esc(txt("one.smallest"))}</p><p><code>${num(callOf(swap.args))}</code></p>
    <dl>${row(breaks ? txt("one.gives") : txt("one.old"), swap.was)}${row(breaks ? txt("one.right") : txt("one.new"), swap.want)}</dl></div>
    ${fired ? `<p><a href="#p-${fired.to}">${esc(txt("one.anti", { name: aname(fired.id), to: pname(fired.to) }))}</a></p>` : breaks && swap.holds === "shared" ? `<p>${esc(txt("one.noanti"))}</p>` : ""}`;
}
function drawOneRun() {
  const { done, stage } = O, kit = D.code[U.prog], all = done?.rows?.length, good = done?.rows?.filter((r) => r.ok).length, bad = done?.rows?.find((r) => !r.ok);
  $("o-run").textContent = stage ? txt("solve.stop") : txt("one.run");
  $("o-run").hidden = !ENGINES[kit.engine];
  $("o-state").textContent = stage === "loading" ? txt("solve.loading", { name: kit.name }) : stage ? txt("solve.running") : done?.error ? done.error
    : done?.slow ? txt("solve.slow", { n: done.slow }) : done?.failed ? txt("solve.failed", { name: kit.name })
    : all ? (good === all ? txt("solve.all", { n: all }) : txt("solve.passed", { n: good, all })) : "";
  $("o-rows").innerHTML = bad ? `<div class="proof"><p><code>${num(callOf(bad.args))}</code></p><dl><div><dt>${esc(txt("one.gives"))}</dt><dd>${bad.error ? num(bad.error) : gave(bad.got ?? null)}</dd></div><div><dt>${esc(txt("one.right"))}</dt><dd>${num(js(bad.want))}</dd></div></dl></div>` : "";
}
async function runOne() {
  const kit = D.code[U.prog], runner = (O.runner[U.prog] ??= makeRunner(kit.engine, kit.run)), { r, swap } = screen(), spec = D.tests[O.lc], key = O.lc + O.swap;
  if (O.stage) return runner.stop();
  const cases = swap ? swap.cases : [...D.ladder[O.lc].steps.map(({ args, want }) => ({ args, want })), ...readCases(spec.cases)];
  O.done = null;
  const done = await runner.run(codeOf(r).map(([line]) => line + "\n").join(""), spec, cases, kit.solutions[O.lc], (stage) => { O.stage = stage; drawOneRun(); });
  O.stage = "";
  if (O.lc + O.swap === key) O.done = done.rows ? { rows: done.rows.map((row, i) => ({ ...row, args: cases[i].args })) } : done;
  drawOneRun();
}
function setOne(change) {
  if (O.stage) O.runner[U.prog].stop();
  if (change.lc) Object.assign(O, { got: {}, last: "", open: false });
  Object.assign(O, { done: null }, change);
  drawOne();
}
for (const id of ["o-sheet", "o-code"]) for (const event of ["click", "keydown"]) $(id).addEventListener(event, (e) => {
  const el = e.target.closest("[data-knobs]");
  if (!el || (event === "keydown" && e.key !== "Enter" && e.key !== " ")) return;
  e.preventDefault();
  const i = [...$(id).querySelectorAll("[data-knobs]")].indexOf(el);
  O.on = el.dataset.knobs.split(" ");
  O.word = el.dataset.a ? +el.dataset.a : null;
  drawOne();
  if (event === "keydown") $(id).querySelectorAll("[data-knobs]")[i].focus();
});
for (const id of ["o-say", "o-rest"]) $(id).addEventListener("click", (e) => {
  const b = e.target.closest("[data-swap]");
  if (!b) return;
  setOne({ swap: b.dataset.swap, on: null });
  scrollTo(0, 0);
  // On a phone the line that breaks may be below the screen.
  [...$("o-code").querySelectorAll(".bad")].pop()?.scrollIntoView({ block: "nearest", inline: "nearest" });
});
$("o-problem").addEventListener("change", (e) => { location.hash = e.target.value; });
$("o-run").addEventListener("click", runOne);

/* ---------- the card: indicators, pattern, form, loops, conditions, simple inputs. The code comes last ---------- */
const plainKnob = (e, knob, value) => knob === "shape" || D.engines[e].knobs[knob][value].usual;      // the form has its own question, the usual needs none
const asksOf = (n) => { const r = D.recipes[n]; return Object.keys(r.knobs).filter((k) => !plainKnob(r.engine, k, r.knobs[k])); };
const rightOf = (n, step) => { const r = D.recipes[n]; return step === "pattern" ? byLc[n].main : step === "form" ? r.shape || "as-is" : step === "loops" ? D.outline[n].shape.join() : step === "steps" ? "seen" : r.knobs[step.slice(2)]; };
const stepsOf = (n) => ["pattern", "form", "loops", ...asksOf(n).map((k) => "k-" + k), "steps"];
function loopsName(key) {
  const [n, deep, self] = key.split(","), parts = [];
  if (self === "true") parts.push(txt("card.self"));
  parts.push(+n ? txt("card.count", { n: +n }) : txt("card.noloops"));
  if (+n > 1 || (+n && self !== "true")) parts.push(+deep > 1 ? txt("card.deep", { n: deep }) : txt("card.flat"));
  return parts.join(", ");
}
const turned = (list, by) => list.map((_, i) => list[(i + by) % list.length]);                        // the right answer must not always be the first
function optionsOf(step) {
  const n = O.lc, r = D.recipes[n], prob = byLc[n], right = rightOf(n, step);
  if (step === "pattern") {
    const res = detect(prob.text), kin = (p) => serves[p] === r.engine || p === r.engine || prob.also.includes(p) || p === right;
    const rest = [...new Set([...Object.keys(res.found).flatMap((k) => M[k].for), ...res.order])].filter((p) => !kin(p)).slice(0, 3);
    return Object.keys(P).filter((p) => p === right || rest.includes(p)).map((p) => ({ v: p, label: pname(p), sub: X.patterns[p].check }));
  }
  if (step === "form") {                                        // only forms that surely do not fit: no phrase asks for them, and sorting loses the answer
    const hinted = (name) => new RegExp(D.shapes[name].re, "i").test(prob.text), order = D.freedom[n]?.order;
    const rest = ["sorted", "arrows", "events", "cells"].filter((v) => v !== right && !hinted(v) && (v !== "sorted" || (order && order !== true)));
    return turned([...new Set([right, "as-is", ...rest])].slice(0, 4), n % 3).map((v) => ({ v, label: X.shapes[v].name }));
  }
  if (step === "loops") {
    const keys = [...new Set(ONE.map((m) => rightOf(m, "loops")))].sort(), at = Math.min(Math.max(0, keys.indexOf(right) - 1 - (n % 2)), keys.length - 4);
    return keys.slice(at, at + 4).map((v) => ({ v, label: loopsName(v) }));
  }
  const knob = step.slice(2), names = { ...D.engines[r.engine].names, ...r.names };
  return Object.keys(D.engines[r.engine].knobs[knob]).map((v) => {
    const kin = ONE.filter((m) => m !== n && D.recipes[m].engine === r.engine && D.recipes[m].knobs[knob] === v).map((m) => `${m}. ${byLc[m].title}`);
    return { v, label: kvalue(r.engine, knob, v, names), sub: kin.length ? txt("card.same", { list: kin }) : "", alone: !kin.length };
  });
}
// The skeleton: one row for every loop and condition. What a knob decides stays a question until it is answered.
function bones(n, known, now) {
  const r = D.recipes[n], names = { ...D.engines[r.engine].names, ...r.names }, { rows } = D.outline[n], self = rows.some(([, kind]) => kind === "self");
  const kinds = { each: txt("card.each"), while: txt("card.while"), fold: txt("card.fold"), if: txt("card.if"), self: txt("card.call"), twice: txt("card.twice") };
  return `<ol class="bones">${rows.map(([depth, kind, key, who]) => {
    const open = (depth || kind !== "each" || self) && who.filter((k) => !plainKnob(r.engine, k, r.knobs[k]) && !known(k));
    return `<li style="--d:${depth}" class="${kind === "if" || kind === "twice" ? "" : "loop"}"><b>${esc(kinds[kind])}</b> ${open?.length ? `<span class="ask${open.includes(now) ? " cur" : ""}">? ${esc(open.map((k) => kname(r.engine, k)).join("; "))}</span>` : `<span>${esc(fill(X.outline[r.engine][key], names))}</span>`}</li>`;
  }).join("")}</ol>`;
}
// The places of a marker. "O(log" goes on to its closing bracket.
const placesOf = (text, at) => at.map(([a, b]) => { const part = text.slice(a, b), end = text.indexOf(")", b); return [a, part.includes("(") && !part.includes(")") && end >= 0 && end - b < 8 ? end + 1 : b]; });
function cluesOf(named) {
  const n = O.lc, prob = byLc[n], r = D.recipes[n], res = detect(prob.text), found = Object.keys(res.found), mine = (k) => M[k].for.includes(prob.main) || M[k].for.includes(r.engine);
  const looks = { given: txt("read.given"), asked: txt("read.asked"), limits: txt("read.limits") };
  const row = (k) => `<li><q>${esc(prob.text.slice(...placesOf(prob.text, res.found[k])[0]))}</q> <b>${esc(mname(k))}</b>${named ? ` <span class="small soft">${esc(txt("card.argues", { names: M[k].for.map(pname) }))}</span>${mine(k) ? `<p class="small">${esc(X.markers[k].why)}</p>` : ""}` : ""}</li>`;
  const list = Object.entries(looks).map(([look, title]) => { const keys = found.filter((k) => M[k].look === look); return keys.length ? `<div><p class="small soft">${esc(title)}</p><ul>${keys.map(row).join("")}</ul></div>` : ""; }).join("");
  const anti = named ? Object.keys(res.fired).filter((id) => ANTI[id].to !== ANTI[id].from).map((id) => `<p class="small"><span class="chip cut">${esc(aname(id))}</span> ${esc(pname(ANTI[id].from))} → <b>${esc(pname(ANTI[id].to))}</b>. ${esc(X.antimarkers[id].broken)}</p>`).join("") : "";
  const note = !named ? "" : !found.some(mine) ? txt("card.blind") : res.order[0] !== prob.main && res.order[0] !== r.engine ? txt("card.pull", { name: pname(res.order[0]) }) : "";
  return `<div class="clues">${list || `<p>${esc(txt("card.noclues"))}</p>`}${anti}${note ? `<p>${esc(note)}</p>` : ""}</div>`;
}
function answerOf(step, s) {
  const n = O.lc, r = D.recipes[n], prob = byLc[n], right = rightOf(n, step);
  if (step === "pattern") return `<p><b>${esc(X.patterns[r.engine].check)}</b> ${esc(X.recipes[n])}</p>${right !== r.engine ? `<p>${esc(txt("card.engine", { name: pname(r.engine) }))}</p>` : ""}
    <p><span class="soft">${esc(txt("card.always"))}:</span> ${esc(X.patterns[right].invariant)}</p>${cluesOf(true)}`;
  if (step === "form") {
    const f = D.freedom[n], view = D.views[n];
    const test = f?.order === true ? (right === "sorted" ? txt("form.free") : "") : f?.order ? txt("form.fixed", { a: inside(f.order[0]), x: js(f.order[1]), b: inside(f.order[2]), y: js(f.order[3]) }) : "";
    return `<p>${esc(X.shapes[right].when)} ${esc(X.shapes[right].gives)}</p>${view ? `<div class="turn"><p class="small soft">${esc(txt("form.input"))}</p><pre>${num(view[0])}</pre><p class="small soft">${esc(txt("form.became"))}</p><pre class="done">${num(view[1])}</pre></div>` : ""}${test ? `<p class="small">${rich(test.replace(/-(?=\d)/g, "−"))}</p>` : ""}`;
  }
  if (step === "loops") { const known = (k) => "k-" + k in O.got; return `${bones(n, known)}<p>${esc(X.outline[r.engine].cost)}</p>${asksOf(n).every(known) ? "" : `<p class="small soft">${esc(txt("card.fills"))}</p>`}`; }
  if (step === "steps") return laddersOf(n);
  const knob = step.slice(2), words = s.words.filter((w) => w.knobs.includes(knob)).map((w) => s.text.slice(w.a, w.b)).join(" … ");
  return `<p>${esc(words ? txt("card.words", { words }) : s.read[knob]?.how === "needs" && s.read[knob].value === right ? txt("card.follows") : txt("card.silent"))}</p>
    <ul class="axis">${optionsOf(step).map((o) => `<li${o.v === right ? ' class="on"' : ""}><b>${esc(o.label)}</b>${o.sub ? `<p class="small">${esc(o.sub)}</p>` : o.v === right ? `<p class="small">${esc(txt("card.only"))}</p>` : ""}</li>`).join("")}</ul>`;
}
// The smallest inputs, every one with what it tests. The steps were counted on the main code language.
function laddersOf(n) {
  const r = D.recipes[n], kit = D.code[progs[0]], seen = new Set(), code = assemble(kit.engines[r.engine], r.knobs, namesFor(D.engines[r.engine], r, D.tests[n], kit));
  return `<div class="climb">${D.ladder[n].steps.map(({ args, want, lines }) => {
    const fresh = lines.filter((l) => !seen.has(l)), who = [...new Set((fresh.length ? fresh : lines).flatMap((l) => owners(r, code[l - 1][2])))];
    lines.forEach((l) => seen.add(l));
    return `<details><summary><code>${num(callOf(args))}</code></summary><p><b>${gave(want)}</b></p><p class="small soft">${esc(txt("card.tests", { list: who.map((k) => (k === "shared" ? txt("card.frame") : kname(r.engine, k))) }))}</p></details>`;
  }).join("")}</div>`;
}
function headOf(step) {
  if (step === "pattern") return [txt("card.pattern"), txt("card.patternq")];
  if (step === "form") return [txt("card.form"), txt("card.formq")];
  if (step === "loops") return [txt("card.loops"), txt("card.loopsq")];
  if (step === "steps") return [txt("card.steps"), txt("card.stepsq")];
  const asks = asksOf(O.lc), knob = step.slice(2);
  return [txt("card.condition", { n: asks.indexOf(knob) + 1, all: asks.length }), kname(D.recipes[O.lc].engine, knob)];
}
function shownAs(step, v) {
  const r = D.recipes[O.lc];
  return step === "pattern" ? pname(v) : step === "form" ? X.shapes[v].name : step === "loops" ? loopsName(v) : step === "steps" ? "" : kvalue(r.engine, step.slice(2), v, { ...D.engines[r.engine].names, ...r.names });
}
function drawCard(s) {
  const n = O.lc, steps = stepsOf(n), now = O.open ? "" : steps.find((x) => !(x in O.got)) || "", known = (k) => "k-" + k in O.got;
  if (!O.open) {
    $("v-one").firstElementChild.className = "wrap one " + ("pattern" in O.got ? ink(byLc[n].main) : "blind");
    $("o-sheet").innerHTML = sheetOf(s);
  }
  const done = (step) => {
    const right = rightOf(n, step), picked = O.got[step], [title, ask] = headOf(step);
    const open = O.all || step === O.last;
    return `<details class="step"${open ? " open" : ""} data-step="${step}"><summary><span class="small soft">${esc(step.startsWith("k-") ? ask : title)}</span> <b>${esc(shownAs(step, right))}</b></summary><div class="found">${
      picked === "shown" || step === "steps" ? "" : `<p><b>${esc(picked === right ? txt("card.right") : txt("card.differs", { picked: shownAs(step, picked) }))}</b></p>`}${answerOf(step, s)}</div></details>`;
  };
  const ask = (step) => {
    const [title, question] = headOf(step);
    return `<section class="step now" data-step="${step}">${step === "pattern" ? `<p class="small soft">${esc(txt("card.clues"))}</p>${cluesOf(false)}` : ""}${"loops" in O.got && O.last !== "loops" && !O.all ? bones(n, known, step.slice(2)) : ""}<p class="small soft">${esc(title)}</p><h3>${esc(question)}</h3>${step === "steps" ? laddersOf(n) + `<p><button class="btn main" data-code>${esc(txt("card.code"))}</button></p>`
      : `<div class="options">${optionsOf(step).map((o) => `<button class="btn" data-pick="${o.v}"><b>${esc(o.label)}</b>${o.sub ? `<span class="small">${esc(o.sub)}</span>` : ""}</button>`).join("")}</div>`}</section>`;
  };
  const list = steps.filter((x) => x in O.got || O.open).map((x) => { O.got[x] ??= "shown"; return done(x); }).join("");
  $("o-card").innerHTML = O.open ? `<details class="whole"><summary><b>${esc(txt("card.title"))}</b></summary>${list}</details>`
    : list + (now ? ask(now) : "") + (now && now !== "steps" ? `<p class="tools later"><button class="btn flat" data-all>${esc(txt("card.all"))}</button><button class="btn flat" data-code>${esc(txt("card.skip"))}</button></p>` : "");
}
// The statement before the code: the indicators, and the words of the conditions that are already answered.
function sheetOf(s) {
  const n = O.lc, prob = byLc[n], r = D.recipes[n], res = detect(prob.text), named = "pattern" in O.got;
  const all = s.words.filter((w) => w.knobs.some((k) => "k-" + k in O.got)).map((w) => ({ a: w.a, b: w.b, cls: w.knobs.includes(O.last.slice(2)) ? "on" : "" }));
  const add = (a, b, cls) => { if (!all.some((x) => overlap(x, { a, b }))) all.push({ a, b, cls }); };
  if (named) for (const [id, at] of Object.entries(res.fired)) if (ANTI[id].to !== ANTI[id].from) at.forEach(([a, b]) => add(a, b, "new"));
  const mine = (k) => M[k].for.includes(prob.main) || M[k].for.includes(r.engine);
  const spans = Object.entries(res.found).flatMap(([k, at]) => placesOf(s.text, at).map(([a, b]) => ({ a, b, k })));
  for (const { a, b, k } of spans.sort((x, y) => mine(y.k) - mine(x.k) || (y.b - y.a) - (x.b - x.a))) add(a, b, named && !mine(k) ? "dim" : "");
  let out = "", at = 0;
  for (const m of all.sort((x, y) => x.a - y.a)) { out += esc(s.text.slice(at, m.a)) + `<mark class="w ${m.cls}">${esc(s.text.slice(m.a, m.b))}</mark>`; at = m.b; }
  return out + esc(s.text.slice(at));
}
$("o-card").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if ("code" in b.dataset) { setOne({ open: true, all: false }); return scrollTo(0, 0); }
  if ("all" in b.dataset) { for (const x of stepsOf(O.lc)) if (x !== "steps") O.got[x] ??= "shown"; return setOne({ all: true, last: "" }); }
  const step = b.closest("[data-step]").dataset.step;
  O.got[step] = b.dataset.pick;
  setOne({ last: step, all: false });
  const card = $("o-card");
  card.querySelector(`[data-step="${step}"]`).scrollIntoView({ block: innerWidth < 760 ? "start" : "nearest" });
  if (!e.detail) card.querySelector(".now button, .now summary")?.focus({ preventScroll: true });   // the keyboard goes on from the next question
});
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-next]")) return;
  const seen = new Set([...store.get("seen", []), O.lc]), fresh = ONE.filter((n) => !seen.has(n)), list = fresh.length ? fresh : ONE.filter((n) => n !== O.lc);
  store.set("seen", fresh.length ? [...seen] : []);
  location.hash = list[Math.floor(Math.random() * list.length)];
});

/* ---------- all patterns on one page ---------- */
function drawMap() {
  $("map").innerHTML = Object.keys(D.engines).map((e) => {
    const names = [e, ...(D.engines[e].serves || [])], own = ONE.filter((n) => D.recipes[n].engine === e), by = {};
    const votes = (k) => Math.max(...names.map((p) => V.votes[k]?.[p] || 0));
    const clues = Object.keys(M).filter((k) => M[k].for.some((p) => names.includes(p)) && votes(k)).sort((a, b) => votes(b) - votes(a)).slice(0, 5);
    for (const n of own) (by[rightOf(n, "loops")] ??= []).push(n);
    // The example is the most ordinary problem: the commonest loops, the commonest length of the skeleton, the most questions.
    const size = (n) => D.outline[n].rows.length, common = Object.values(by).sort((a, b) => b.length - a.length)[0], twins = (n) => common.filter((m) => size(m) === size(n)).length;
    const first = common.slice().sort((a, b) => twins(b) - twins(a) || asksOf(b).length - asksOf(a).length)[0];
    const part = (title, body) => `<div><dt>${esc(title)}</dt><dd>${body}</dd></div>`;
    return `<article class="${ink(e)}"><h2><span>${names.map((p) => esc(pname(p))).join(", ")}</span></h2><p>${esc(X.patterns[e].gist)}.</p><dl>
      ${part(txt("map.clues"), `<span class="tags">${clues.map((k) => `<span class="chip">${esc(mname(k))}</span>`).join("")}</span>`)}
      ${part(txt("map.check"), esc(X.patterns[e].check))}
      ${part(txt("map.loops"), Object.entries(by).sort().map(([key, list]) => `<p><b>${esc(loopsName(key))}</b> <span class="soft small">${list.join(", ")}</span></p>`).join(""))}
      ${part(`${txt("map.bones")} (${first})`, bones(first, () => false))}
      ${part(txt("map.ask"), `<ul>${Object.keys(D.engines[e].knobs).map((k) => `<li>${esc(kname(e, k))}</li>`).join("")}</ul>`)}
      ${part(txt("map.problems"), own.map((n) => `<a href="#${n}">${n}. ${esc(byLc[n].title)}</a>`).join("<br>"))}</dl></article>`;
  }).join("");
}

/* ---------- routing ---------- */
function route() {
  const h = location.hash.slice(1) || "one";
  let view = h;
  if (ONE.includes(+h)) { view = "one"; if (O.lc !== +h) setOne({ lc: +h, swap: "", on: null }); store.set("one", O.lc); }
  if (h.startsWith("p-") && P[h.slice(2)]) { view = "patterns"; B.p = h.slice(2); }
  const solve = h.startsWith("solve-"), n = h.slice(h.indexOf("-") + 1);
  if ((solve || h.startsWith("lc-")) && byLc[n]) { view = "read"; R.lc = +n; R.ownOn = false; R.sel = null; store.set("lc", R.lc); }
  if (!$("v-" + view)) view = "one";
  document.body.classList.toggle("just", view === "one" || view === "map");
  $("o-more").hidden = $("o-map").hidden = view !== "one";
  $("foot").hidden = view === "one" || view === "map";
  $("o-more").firstElementChild.href = "#lc-" + O.lc;
  for (const s of document.querySelectorAll("main>section")) s.classList.toggle("on", s.id === "v-" + view);
  for (const a of document.querySelectorAll("nav a")) a.hash === "#" + view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  stop();
  if (view === "one") { drawOne(); scrollTo(0, 0); }
  if (view === "map") { drawMap(); scrollTo(0, 0); }
  if (view === "read") drawReader();
  if (view === "patterns") { drawPattern(); if (h.startsWith("p-")) $("detail").scrollIntoView({ block: "start" }); else scrollTo(0, 0); }
  if (view === "train") { T.lc ? drawTrainer() : nextTask(); scrollTo(0, 0); }
  if (view === "how") { curve(); scrollTo(0, 0); }
  if (view === "read" && h !== "read") solve ? $("solve").scrollIntoView({ block: "start" }) : scrollTo(0, 0);
}
addEventListener("hashchange", route);
addEventListener("resize", curve);

/* ---------- switches ---------- */
function progPick() {                                          // shown once there is a second code language
  return progs.length < 2 ? "" : `<select class="prog" aria-label="${esc(txt("nav.prog"))}">${progs.map((p) => `<option value="${p}"${p === U.prog ? " selected" : ""}>${esc(D.code[p].name)}</option>`).join("")}</select>`;
}
function choose(what, value) {
  U[what] = value;
  store.set(what, value);
  if (what === "lang" && asked) history.replaceState(null, "", location.pathname + location.hash);
  refresh();
}
function refresh() {                                           // redraw everything in place, without moving the reader
  X = D.lang[U.lang];
  plural = new Intl.PluralRules(U.lang);
  document.documentElement.lang = U.lang;
  for (const el of document.querySelectorAll("[data-t]")) el.innerHTML = rich(txt(el.dataset.t));
  for (const name of ["aria-label", "placeholder", "alt", "title", "content"])
    for (const el of document.querySelectorAll(`[data-t-${name}]`)) el.setAttribute(name, txt(el.getAttribute("data-t-" + name)));
  const fillPick = (id, list, name) => { $(id).innerHTML = list.map((v) => `<option value="${v}"${v === U[id] ? " selected" : ""}>${esc(name(v))}</option>`).join(""); $(id).hidden = list.length < 2; };
  fillPick("lang", langs, (l) => D.lang[l].page.name);
  fillPick("art", D.sets, (s) => X.sets[s].name);
  drawBoard();
  drawHow();
  if ($("v-one").classList.contains("on")) drawOne();
  if ($("v-map").classList.contains("on")) drawMap();
  if ($("v-read").classList.contains("on")) drawReader();
  if ($("v-train").classList.contains("on")) drawTrainer();
  if ($("v-patterns").classList.contains("on")) { const { run, f } = B; drawPattern(); Object.assign(B, { run, f }); $("player").innerHTML = ""; drawPlayer(); }
  curve();
}
$("lang").addEventListener("change", (e) => choose("lang", e.target.value));
$("art").addEventListener("change", (e) => choose("art", e.target.value));
document.addEventListener("change", (e) => { if (e.target.matches(".prog")) { if (W.stage) W.runner[U.prog].stop(); W.done = null; choose("prog", e.target.value); } });
// Only the main set is inside the page. If the page was saved without its img/ folder, go back to that set.
document.addEventListener("error", (e) => { if (e.target.tagName === "IMG" && U.art !== D.sets[0]) choose("art", D.sets[0]); }, true);
refresh();
route();
}
