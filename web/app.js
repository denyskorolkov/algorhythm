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
  tips: !!store.get("tips", ""),                                 // the words of explanation are put away until asked for
  whole: !!store.get("whole", ""),                               // the player shows all the code, not three lines
};

/* ---------- light or dark: as the system says, until the reader picks ---------- */
const dark = () => (U.theme ? U.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches);
const shade = () => { if (U.theme) document.documentElement.dataset.theme = U.theme; $("theme").textContent = dark() ? "☀" : "☾"; };
U.theme = known(["", "light", "dark"], store.get("theme", ""));
shade();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", shade);
$("theme").addEventListener("click", () => { store.set("theme", U.theme = dark() ? "light" : "dark"); shade(); });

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
const siteUrl = (id, n) => D.sites[id].url.replace("{lc}", n).replace("{slug}", byLc[n]?.slug ?? D.links[n]);
const lc = (n) => siteUrl("leetcode", n);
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
const B = { p: "window", at: "", v: 0, run: 0, next: 0, f: 0, timer: 0 };   // at: whose arrows are shown, v: the problem of the variations, next: the run to open with the next pattern
const fams = D.families;
const drawBoard = () => { $("board").innerHTML = fams.map((f) => `<div class="fam ${INK[f]}"><h3>${esc(X.families[f].name)}</h3>${Object.keys(P).filter((p) => P[p].family === f)
  .map((p) => `<button class="tile" data-p="${p}" data-to="${esc(txt("patterns.here"))}">${pic(p)}<span>${esc(pname(p))}</span></button>`).join("")}</div>`).join("")
  + `<svg class="wires" aria-hidden="true"><defs><marker id="tip1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1 9 5 1 9" style="fill:none;stroke:var(--ink);stroke-width:2"/></marker></defs><g></g></svg>`; };
for (const event of ["pointerover", "focusin"]) $("board").addEventListener(event, (e) => { const t = e.target.closest("[data-p]"); if (t && t.dataset.p !== B.at) { B.at = t.dataset.p; wires(); } });
$("board").addEventListener("click", (e) => { const t = e.target.closest("[data-p]"); if (t) { location.hash = "p-" + t.dataset.p; } });

function wires() {
  const board = $("board"), box = board.getBoundingClientRect();
  if (!box.width) return;
  const rect = (p) => { const r = board.querySelector(`[data-p="${p}"]`).getBoundingClientRect(); return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, w: r.width / 2, h: r.height / 2 }; };
  const edge = (c, t) => { const dx = t.x - c.x, dy = t.y - c.y, k = Math.min(Math.abs(dx) > 0.5 ? c.w / Math.abs(dx) : 9, Math.abs(dy) > 0.5 ? c.h / Math.abs(dy) : 9); return [c.x + dx * k, c.y + dy * k]; };
  const targets = new Set();
  const lines = D.anti.filter((a) => a.from === B.at && a.to !== a.from).map((a) => {
    targets.add(a.to);
    const s = rect(a.from), t = rect(a.to), [x1, y1] = edge(s, t), [x2, y2] = edge(t, s);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, bend = 0.12;
    return `<path marker-end="url(#tip1)" d="M${x1} ${y1} Q${mx - (y2 - y1) * bend} ${my + (x2 - x1) * bend} ${x2} ${y2}"/>`;
  });
  board.querySelector(".wires g").innerHTML = lines.join("");
  for (const t of board.querySelectorAll(".tile")) {
    t.classList.toggle("on", t.dataset.p === B.at);
    t.classList.toggle("to", targets.has(t.dataset.p));
  }
}
const ro = new ResizeObserver(() => { wires(); curve(); });
ro.observe($("board"));

// Moves: the steps that solutions of different patterns share. The lines come from the code, see algorhythm/moves.py.
const movesOf = (list) => Object.keys(D.moves).filter((m) => D.moves[m].some(([n]) => list.includes(n)));
const patternsOf = (m) => [...new Set(D.moves[m].map(([n]) => byLc[n].main))];
const moveLinks = (list) => `<ul class="movelinks">${movesOf(list).map((m) => `<li><a href="#m-${m}">${esc(X.moves[m].name)}</a> <span class="small soft">${esc(txt("moves.also", { n: patternsOf(m).length }))}</span></li>`).join("")}</ul>`;
function drawMoves() {
  const open = new Set([...$("moves").querySelectorAll("details[open]")].map((x) => x.id));
  $("moves").innerHTML = Object.keys(D.moves).map((m) => `<details class="move" id="m-${m}"${open.has("m-" + m) ? " open" : ""}><summary><span><b>${esc(X.moves[m].name)}</b><span class="small soft">${esc(txt("moves.seen", { n: D.moves[m].length }))}</span></span><span class="faces">${patternsOf(m).map((p) => `<img src="${src(p)}" alt="${esc(pname(p))}" title="${esc(pname(p))}">`).join("")}</span></summary>
    <p>${esc(X.moves[m].idea)}</p><p><b>${esc(txt("moves.when"))}</b> ${esc(X.moves[m].when)}</p>${tools("m-" + m)}
    <div>${D.moves[m].map(([n, line]) => `<div class="moverow"><span><a href="#${n}">${n}. ${esc(byLc[n].title)}</a><span class="small soft">${esc(pname(byLc[n].main))}</span></span><code>${esc(line)}</code></div>`).join("")}</div></details>`).join("");
}
const stepsHow = (p) => `<ol class="steps-how">${X.patterns[p].how.map((step) => `<li>${esc(step)}</li>`).join("")}</ol><p class="whyso"><b>${esc(txt("study.why"))}</b> ${esc(X.patterns[p].why)}</p>`;
function drawPattern() {
  const p = B.p, x = X.patterns[p], c = ink(p);
  const voters = Object.keys(M).filter((k) => V.votes[k]?.[p]).sort((a, b) => V.votes[b][p] - V.votes[a][p]);
  const out = D.anti.filter((a) => a.from === p), into = D.anti.filter((a) => a.to === p && a.from !== p);
  const move = (a) => { const e = E.anti[a.id]; return e.n < 4 ? `<span class="soft">${esc(txt("patterns.theory", { n: e.n }))}</span>` : `${esc(pname(a.from))}: ${pct(e.from[0])} → ${pct(e.from[1])}` + (a.from === a.to ? "" : `<br>${esc(pname(a.to))}: ${pct(e.to[0])} → <b>${pct(e.to[1])}</b>`); };
  const lesson = ownOf(p).length;
  $("detail").className = "pattern " + c;
  $("detail").innerHTML = `<div class="wrap band"><p><a href="#patterns">${esc(txt("study.all"))}</a></p><div class="phead"><img src="${src(p)}" alt=""><div><h1 id="ptitle">${esc(x.name)}</h1><p class="inv"><span>${esc(x.gist)}</span></p>
      ${lesson ? `<p class="tools" style="margin-top:18px"><a class="btn main" href="#learn-${p}">${esc(txt("study.learn", { n: lesson }))}</a> <a class="btn" href="#check-${p}">${esc(txt("check.mine"))}</a></p>` : ""}${tools("p-" + p)}</div></div></div>
    <div class="wrap band"><h2>${esc(txt("study.works"))}</h2>${stepsHow(p)}<div class="detail" style="margin-top:20px"><dl style="margin:0"><div><dt>${esc(txt("patterns.check"))}</dt><dd>${esc(x.check)}</dd></div><div><dt>${esc(txt("card.always"))}</dt><dd>${esc(x.invariant)}</dd></div>
      ${x.knobs ? `<div><dt>${esc(txt("patterns.knobs"))}</dt><dd><ul>${x.knobs.map((k) => `<li>${esc(k)}</li>`).join("")}</ul></dd></div>` : ""}</dl><div class="player ${c}" id="player"></div></div></div>
    <div class="wrap band">${repeatsOf(p)}</div>
    ${serves[p] ? `<div class="wrap band" id="varies">${variesOf(p)}</div>` : ""}
    <div class="wrap band">${conceptList(ownOf(p))}</div>
    ${movesOf(ownOf(p)).length ? `<div class="wrap band"><h2>${esc(txt("moves.here"))}</h2><p>${esc(txt("moves.herenote"))}</p>${moveLinks(ownOf(p))}</div>` : ""}
    <div class="wrap band"><h2>${esc(out.length ? txt("patterns.breaks") : txt("patterns.nobreaks"))}</h2><div class="rows" style="margin-top:12px">${out.map((a) => `<div class="row"><div><span class="chip cut">${esc(aname(a.id))}</span> ${a.from === a.to ? "" : `→ <a href="#p-${a.to}"><b>${esc(pname(a.to))}</b></a>`}<p style="margin-top:8px">${esc(X.antimarkers[a.id].broken)} ${esc(X.antimarkers[a.id].fix)}</p></div><p class="small">${move(a)}</p></div>`).join("")}</div>
      ${into.length ? `<p style="margin-top:18px">${esc(txt("patterns.into"))} ${into.map((a) => `<a href="#p-${a.from}">${esc(pname(a.from))}</a> (${esc(txt("curve.quote", { name: aname(a.id) }))})`).join(", ")}.</p>` : ""}</div>
    <div class="wrap band two"><div><h3>${esc(txt("patterns.voters"))}</h3><div class="rows" style="margin-top:12px">${voters.map((k) => `<div class="row"><div><span class="chip ${c}">${esc(mname(k))} +${V.votes[k][p]}</span><p class="small" style="margin-top:6px">${esc(X.markers[k].why)}</p></div><div class="bars">${V.seen[k].share[p] != null ? bar(txt("patterns.with"), V.seen[k].share[p], "", c) + bar(txt("why.all"), V.base[p], "base") : `<span class="small soft">${esc(txt("patterns.byhand"))}</span>`}</div></div>`).join("")}</div></div>
      <div><div class="codehead" style="margin-top:0"><h3>${esc(txt("patterns.skeleton"))}</h3><span class="tools">${progPick()}<button class="btn flat" id="copy">${esc(txt("patterns.copy"))}</button></span></div><pre id="code">${esc(code(p))}</pre>
      <h3 style="margin-top:24px">${esc(txt("patterns.problems"))}</h3><div class="lcs">${P[p].lc.map((n) => `<a class="btn flat" href="${byLc[n] ? "#" + n : lc(n)}" title="${esc(D.links[n])}">${n}</a>`).join("")}</div></div></div>`;
  $("copy").addEventListener("click", (e) => navigator.clipboard.writeText(code(p)).then(() => { e.target.textContent = txt("patterns.copied"); }, () => { e.target.textContent = txt("patterns.nocopy"); }));
  B.run = B.next;
  B.next = 0;
  B.f = 0;
  stop();
  drawPlayer();
}
$("detail").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { B.v = +b.dataset.v; $("varies").innerHTML = variesOf(B.p); $("varies").querySelector(`[data-v="${B.v}"]`).focus({ preventScroll: true }); } });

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
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); el.form ? el.form.requestSubmit() : $("s-run")?.click(); return; }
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
const ALL = D.problems.map((x) => x.lc).sort((a, b) => a - b);
const O = { lc: known(ALL, store.get("one", 0), 209), swap: "", on: null, stage: "", done: null, runner: {}, got: {}, last: "", all: false, open: false, axis: "pattern", knob: "", own: false, text: store.get("own", ""), learn: null, hint: false, helped: 0 };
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

// No other problem of the family sets the knob this way.
const alone = (r, knob) => Object.values(D.recipes).filter((x) => x.engine === r.engine && x.knobs[knob] === r.knobs[knob]).length === 1;
// The lines to know by heart are listed next to the code of every language: by engine, or by problem when it has no engine.
const byHeart = (home, line) => !!D.code[U.prog].keys[home]?.some((part) => line.includes(part));
// Two marks, in front of a line of code and next to a condition: "only here" and "learn by heart". Each is explained once, under the code.
const signs = (only, heart) => `${only ? " only" : ""}${heart ? " heart" : ""}`;
const badges = (only, heart) => `${only ? `<i class="tag only">${esc(txt("marks.only"))}</i>` : ""}${heart ? `<i class="tag heart">${esc(txt("marks.heart"))}</i>` : ""}`;
const legend = (only, heart, frame) => `<p class="legend small">${only ? `<span class="only">${esc(txt("marks.onlynote"))}</span>` : ""}${heart ? `<span class="heart">${esc(txt("marks.heartnote"))}</span>` : ""}${frame ? `<span class="quiet">${esc(frame)}</span>` : ""}</p>`;

// Everything the screen shows now.
function screen(n = O.lc, swap = SWAPS[O.swap]) {
  const base = D.recipes[n], own = D.swaps.filter((s) => s.lc === n).sort((x, y) => bends(x) - bends(y)), from = byLc[n].text;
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
  const c = subject(), asking = lessonAsks();
  if (!asking) O.open = ["code", "swap"].includes(O.axis) && !!c.r;
  drawPick(c, asking);
  $("o-box").hidden = !O.open || !c.r;
  const live = () => { if (!asking && walks(c, O.axis)) drawWalk(c, O.axis); };
  if (!O.open || !c.r) { $("o-say").innerHTML = $("o-rest").innerHTML = ""; return live(); }
  const s = screen(), { r, swap, text } = s;
  const breaks = swap && s.r === s.base, on = (knob) => O.on && O.on.includes(knob);
  let html = "", at = 0;
  // A changed word that gives no line still has to be seen.
  const marks = [...s.words.filter((w) => O.axis !== "swap" || w.swaps.length), ...s.fresh.filter((f) => !s.words.some((w) => overlap(w, f))).map((f) => ({ ...f, knobs: [] }))].sort((x, y) => x.a - y.a);
  for (const w of marks) {
    const now = s.fresh.some((f) => overlap(f, w)), tag = w.knobs.length ? ` tabindex="0" role="button" data-a="${w.a}" data-knobs="${w.knobs.join(" ")}"` : "";
    html += esc(text.slice(at, w.a)) + `<mark class="w${now ? " new" : ""}${w.knobs.some(on) ? " on" : ""}"${tag}>${esc(text.slice(w.a, w.b))}</mark>`;
    at = w.b;
  }
  $("o-sheet").innerHTML = html + esc(text.slice(at));

  const code = codeOf(r), lines = swap && !breaks ? compare(codeOf(s.base), code) : code.map((l) => ["", ...l]);
  const any = {};
  $("o-code").innerHTML = lines.map(([sign, line, , all]) => {
    const who = owners(sign === "-" ? s.base : r, all), bad = line && breaks && who.includes(swap.holds);
    const own = line && sign !== "-" && who[0] !== "shared", only = own && who.some((k) => alone(r, k)), heart = line && sign !== "-" && byHeart(r.engine, line);
    any.only ||= only; any.heart ||= heart;
    return `<span class="ln${signs(only, heart)}${sign === "-" ? " gone" : line && (sign || who.some(on)) ? " on" : ""}${bad ? " bad" : ""}${who[0] === "shared" ? " quiet" : ""}${line ? "" : " gap"}"${sign === "-" || !line ? "" : ` tabindex="0" role="button" data-knobs="${who.join(" ")}"`}>${esc(line)}\n</span>`;
  }).join("");
  live();                                                        // after the code: the player lights its line there
  $("o-key").innerHTML = `<p class="small"><a href="#syntax-${O.lc}">${esc(txt("syntax.link"))}</a></p>`;
  if ($("o-legend")) $("o-legend").innerHTML = legend(any.only, any.heart, txt("marks.frame", { name: pname(r.engine), n: Object.values(D.recipes).filter((x) => x.engine === r.engine).length }));
  drawSaid(s);
  drawOneRun();
}
// What is said about the word or the line that is picked.
function drawSaid(s) {
  const { r, swap } = s, names = { ...D.engines[r.engine].names, ...r.names }, breaks = swap && s.r === s.base;
  $("o-say").innerHTML = O.axis !== "swap" ? "" : buttons(s.own, swap) + (swap ? sayOf(s, breaks) : "");
  $("o-rest").innerHTML = (O.on || []).map((k) => `<p>${esc(reason(s, k, names))}</p>`).join("") + (O.on && !swap && O.axis === "code" ? offer(s) : "") + (swap ? proofOf(s, breaks) + `<p><button class="btn" data-swap="">${esc(txt("one.back"))}</button></p>` : "");
}
function unpick() {                                             // the player went on: only its own line stays lit
  if (!O.on || O.swap) return;
  O.on = O.word = null;
  for (const id of ["o-sheet", "o-code"]) for (const el of $(id).querySelectorAll(".on")) el.classList.remove("on");
  drawSaid(screen());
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
const swapsOf = (n) => D.swaps.filter((x) => String(x.lc) === String(n));
const buttons = (list, on) => `<div class="swaps">${list.map((x) => `<button class="btn${x === on ? " main" : ""}" aria-pressed="${x === on}" data-swap="${x.id}"><span>${num(x.edits[0][0])} → <b>${num(x.edits[0][1])}</b></span></button>`).join("")}</div>`;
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
  const kit = D.code[U.prog], runner = runnerOf(U.prog), { r, swap } = screen(), spec = D.tests[O.lc], key = O.lc + O.swap;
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
  if (change.lc) Object.assign(O, { got: {}, last: "", all: false, open: false, hint: false, helped: 0, knob: "", swap: "", on: null });
  Object.assign(O, { done: null }, change);
  drawOne();
  showAddress();
}
for (const id of ["o-sheet", "o-code"]) for (const event of ["click", "keydown"]) $(id).addEventListener(event, (e) => {
  const el = e.target.closest("[data-knobs]");
  if (!el || (event === "keydown" && e.key !== "Enter" && e.key !== " ")) return;
  e.preventDefault();
  const i = [...$(id).querySelectorAll("[data-knobs]")].indexOf(el);
  // On the tab of swaps a word is a button of its own: it puts in what it can be replaced with, and back.
  const swap = id === "o-sheet" && O.axis === "swap" && screen().words.find((w) => w.a === +el.dataset.a)?.swaps[0]?.id;
  if (swap) return setOne({ swap: O.swap === swap ? "" : swap, on: null });
  const word = el.dataset.a ? +el.dataset.a : null, again = O.on?.join(" ") === el.dataset.knobs && (id === "o-code" || O.word === word);
  O.on = again ? null : el.dataset.knobs.split(" ");             // the second tap lets it go
  O.word = again ? null : word;
  drawOne();
  if (event === "keydown") $(id).querySelectorAll("[data-knobs]")[i].focus();
});
for (const id of ["o-say", "o-rest"]) $(id).addEventListener("click", (e) => {
  const b = e.target.closest("[data-swap]");
  if (!b) return;
  setOne({ axis: "swap", swap: b.dataset.swap, on: null });
  scrollTo(0, 0);
  // On a phone the line that breaks may be below the screen.
  [...$("o-code").querySelectorAll(".bad")].pop()?.scrollIntoView({ block: "nearest", inline: "nearest" });
});
$("o-problem").addEventListener("change", (e) => { location.hash = addressOf(e.target.value, calm()); });
$("o-run").addEventListener("click", runOne);

/* ---------- the solution line by line ---------- */
/*{{walk}}*/

/* ---------- the analyzer: pick an axis, see its words in the statement and its answer ---------- */
const A = D.axes, AX = () => X.axes;
const spansOf = (re, text) => (re ? [...text.matchAll(new RegExp(re, "gi"))].map((m) => [m.index, m.index + m[0].length]) : []);
const often = (list) => { const n = {}; for (const x of list) n[x] = (n[x] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; };
const quotes = (list) => list.map((w) => txt("look.quote", { word: w })).join(", ");
// Another problem opens on the same tab, but never on its code.
const calm = () => (["code", "swap"].includes(O.axis) || O.own ? "pattern" : O.axis);
const links = (list, now) => `<span class="nums">${list.map((n) => `<a href="#${$("v-one").classList.contains("on") ? addressOf(n, calm()) : n}" title="${esc(byLc[n].title)}"${n === now ? ' aria-current="true"' : ""}>${n}</a>`).join("")}</span>`;

// What is being looked at: a problem we know, with facts, or a statement of the reader, where everything is a guess from words.
function subject(n) {
  if (O.own && !n) {
    const res = detect(O.text), said = Object.keys(res.found), named = new Set([...said.flatMap((k) => M[k].for), ...Object.keys(res.fired).map((id) => ANTI[id].to)]);
    const p = said.length ? res.order.find((x) => named.has(x)) ?? res.order[0] : null, e = p && serves[p];          // at least one phrase must speak for it, being common is not enough
    return { own: true, text: O.text, res, p, e, near: D.problems.filter((x) => x.main === p).map((x) => x.lc), read: e ? tune(O.text, D.engines[e]) : {} };
  }
  n ??= O.lc;
  const r = D.recipes[n], text = byLc[n].text;
  return { n, text, res: detect(text), p: byLc[n].main, r, e: r?.engine, f: A.facts[n], s: r && screen(n, null) };
}
// "n <= 50000", "n <= 2 * 10^5", and "n <= 2 * 105", which is what is left of a power after copying from LeetCode.
// Draw something of another problem without leaving this one.
function asIf(n, draw) {
  const { lc, own, swap, knob } = O;
  Object.assign(O, { lc: n, own: false, swap: "", knob: "" });
  try { return draw(); } finally { Object.assign(O, { lc, own, swap, knob }); }
}
const SORTS = { sub: "subs", cache: "caches", struct: "structs" };                  // axes whose answer is one of a few kinds, and where their words live
const sizeOf = (raw) => raw.replace(/[ ,]/g, "").split(/[*×]/).reduce((all, part) => { const [base, power] = part.split("^"), lost = part.match(/^10([2-9])$/); return all * (lost ? 10 ** lost[1] : power ? base ** power : +part); }, 1);
function limitsOf(text) {
  const all = [...text.matchAll(new RegExp(A.size.re, "gi"))].map((m) => ({ a: m.index, b: m.index + m[0].length, n: sizeOf(m[1]), main: new RegExp(A.size.main, "i").test(m[0]) }));
  return all.some((x) => x.main) ? all.filter((x) => x.main) : all;
}
function speedOf(text) {
  if (spansOf(A.size.log, text).length) return { row: "log", said: true };
  if (spansOf(A.size.linear, text).length) return { row: "linear", said: true };
  const all = limitsOf(text);
  if (!all.length) return null;
  const n = Math.max(...all.map((x) => x.n));
  return { n, row: Object.keys(A.time).find((k) => n <= (A.time[k].most ?? Infinity)) };
}
// The row of the axis `sub` or `cache`. For an unknown statement: the one its words ask for, or the one most problems of the pattern share.
function kindOf(c, axis) {
  if (axis === "struct") return c.f ? c.f.struct[0] : often(c.near.map((n) => A.facts[n].struct[0])) ?? null;
  if (c.f) return c.f[axis];
  const near = c.near.map((n) => A.facts[n][axis]), asked = near.filter((k) => spansOf(A[axis][k].re, c.text).length), best = often(asked.length ? asked : near);
  return asked.length || near.filter((k) => k === best).length * 2 > near.length ? best : null;
}
const loopsOf = (c) => (c.f ? c.f.loops?.join() : c.near.length ? often(c.near.map((n) => A.facts[n].loops?.join()).filter(Boolean)) : null);
const dataOf = (c) => (c.f ? c.f.data.map(([, kind]) => kind) : Object.keys(A.data).filter((k) => spansOf(A.data[k], c.text).length));

const plainKnob = (e, knob, value) => knob === "shape" || D.engines[e].knobs[knob][value].usual;      // the form has its own place, the usual needs no question
const asksOf = (n) => { const r = D.recipes[n]; return Object.keys(r.knobs).filter((k) => !plainKnob(r.engine, k, r.knobs[k])); };
const formOf = (n) => (D.recipes[n] || D.exceptions[n]).shape || "as-is";
const namesIn = (n) => ({ ...D.engines[D.recipes[n].engine].names, ...D.recipes[n].names });
function loopsName(key) {
  const [n, deep, self] = key.split(","), parts = [];
  if (self === "true") parts.push(txt("card.self"));
  parts.push(+n ? txt("card.count", { n: +n }) : txt("card.noloops"));
  if (+n > 1 || (+n && self !== "true")) parts.push(+deep > 1 ? txt("card.deep", { n: deep }) : txt("card.flat"));
  return parts.join(", ");
}
// The answer of an axis in two or three words: a number or a pattern.
function valueOf(c, axis) {
  if (axis === "code") return D.code[U.prog].name;
  if (axis === "swap") return txt("look.swaps", { n: swapsOf(c.n).length });
  if (axis === "time") { const t = speedOf(c.text); return c.f ? c.f.time : t ? AX().speeds[t.row].name : txt("look.unsaid"); }
  if (axis === "data") { const kinds = dataOf(c); return [...new Set(kinds)].map((k) => fill(AX().kinds[k], { n: kinds.filter((x) => x === k).length })).join(", ") || txt("look.unsaid"); }
  if (!c.p) return txt("look.unsaid");
  if (axis === "pattern") return pname(c.p);
  if (axis === "loops") { const key = loopsOf(c); return key ? loopsName(key) : txt("look.each"); }
  if (axis === "cond") return c.r ? txt("look.conds", { n: asksOf(c.n).length }) : c.own && c.e ? txt("look.conds", { n: Object.values(c.read).filter((x) => x.how === "phrase").length }) : txt("look.ownway");
  if (axis === "struct" && c.f) return c.f.struct.map((k) => AX().structs[k].short).join(", ");
  return AX()[SORTS[axis]][kindOf(c, axis)]?.short ?? txt("look.unsaid");
}

/* the words of an axis in the statement */
// The places of a marker. "O(log" goes on to its closing bracket.
const placesOf = (text, at) => at.map(([a, b]) => { const part = text.slice(a, b), end = text.indexOf(")", b); return [a, part.includes("(") && !part.includes(")") && end >= 0 && end - b < 8 ? end + 1 : b]; });
const speaks = (c, k) => M[k].for.includes(c.p) || M[k].for.includes(c.e);
function clueMarks(c) {
  const cut = Object.entries(c.res.fired).flatMap(([id, at]) => (ANTI[id].to !== ANTI[id].from ? at.map(([a, b]) => ({ a, b, cls: "new" })) : []));
  const said = Object.entries(c.res.found).flatMap(([k, at]) => placesOf(c.text, at).map(([a, b]) => ({ a, b, cls: speaks(c, k) ? "" : "dim" })));
  return [...cut, ...said.sort((x, y) => (x.cls === "dim") - (y.cls === "dim") || (y.b - y.a) - (x.b - x.a))];
}
const wordsOf = (c, knob) => (c.s ? c.s.words.filter((w) => !knob || w.knobs.includes(knob)) : Object.entries(c.read || {}).filter(([k, v]) => v.at && (!knob || k === knob)).map(([, v]) => ({ a: v.at[0][0], b: v.at[0][1] })));
function marksOf(c, axis, knob = "") {
  const plain = (list) => list.map(([a, b]) => ({ a, b, cls: "" }));
  const all = {
    pattern: () => clueMarks(c),
    swap: () => [],                                              // the screen of the code draws its own words
    time: () => [...limitsOf(c.text), ...plain([...spansOf(A.size.log, c.text), ...spansOf(A.size.linear, c.text)])],
    data: () => (c.f ? plain(c.f.data.map(([, , words]) => [c.text.indexOf(words), c.text.indexOf(words) + words.length])) : plain(Object.values(A.data).flatMap((re) => spansOf(re, c.text)))),
    loops: () => { const turns = new Set(c.r ? D.outline[c.n].rows.flatMap(([, kind, , who]) => (["each", "while", "fold", "self"].includes(kind) ? who : [])) : []); return [...(c.s ? c.s.words.filter((w) => w.knobs.some((k) => turns.has(k))) : []), ...clueMarks(c).filter((m) => !m.cls)]; },
    cond: () => wordsOf(c, knob),
    code: () => wordsOf(c, ""),
  }[axis] ?? (() => { const home = axis === "struct" ? "cache" : axis; return plain(spansOf(A[home][kindOf(c, home)]?.re, c.text)); });       // the words that ask to remember name the structure too
  const keep = [];
  for (const { a, b, cls = "" } of all()) if (a >= 0 && !keep.some((k) => overlap(k, { a, b }))) keep.push({ a, b, cls });
  return keep.sort((x, y) => x.a - y.a);
}
function marked(text, marks) {
  let out = "", at = 0;
  for (const m of marks) { out += esc(text.slice(at, m.a)) + `<mark class="w ${m.cls}">${esc(text.slice(m.a, m.b))}</mark>`; at = m.b; }
  return out + esc(text.slice(at));
}
const said = (c, marks) => [...new Set(marks.filter((m) => m.cls !== "dim").map((m) => c.text.slice(m.a, m.b)))];

/* the skeleton */
// One row for every loop and condition. What a knob decides stays a question until it is known.
const kindName = (kind) => ({ each: txt("card.each"), while: txt("card.while"), fold: txt("card.fold"), if: txt("card.if"), self: txt("card.call"), twice: txt("card.twice") })[kind];
const boneRow = (depth, kind, body) => `<li style="--d:${depth}" class="${kind === "if" || kind === "twice" ? "" : "loop"}"><b>${esc(kindName(kind))}</b> ${body}</li>`;
function bones(n, known = () => true, now) {
  const r = D.recipes[n], names = namesIn(n), { rows } = D.outline[n], self = rows.some(([, kind]) => kind === "self");
  return `<ol class="bones">${rows.map(([depth, kind, key, who]) => {
    const open = (depth || kind !== "each" || self) && who.filter((k) => !plainKnob(r.engine, k, r.knobs[k]) && !known(k));
    return boneRow(depth, kind, open?.length ? `<span class="ask${open.includes(now) ? " cur" : ""}">? ${esc(open.map((k) => kname(r.engine, k)).join("; "))}</span>` : `<span>${esc(fill(X.outline[r.engine][key], names))}</span>`);
  }).join("")}</ol>`;
}

/* what every axis says */
const listOf = (rows) => `<ul class="axis">${rows.map(({ on, name, sub, lcs, now }) => `<li${on ? ' class="on"' : ""}><b>${esc(name)}</b>${sub ? `<p class="small">${esc(sub)}</p>` : ""}${lcs?.length ? links(lcs, now) : ""}</li>`).join("")}</ul>`;
function cluesOf(c) {
  const found = Object.keys(c.res.found).sort((x, y) => speaks(c, y) - speaks(c, x));
  const row = (k) => `<li class="${speaks(c, k) ? "" : "off"}"><q>${esc(c.text.slice(...placesOf(c.text, c.res.found[k])[0]))}</q> <b>${esc(mname(k))}</b> <span class="small soft">${esc(txt("card.argues", { names: M[k].for.map(pname) }))}</span><p class="small">${esc(X.markers[k].why)}</p></li>`;
  const anti = Object.keys(c.res.fired).filter((id) => ANTI[id].to !== ANTI[id].from).map((id) => `<p><span class="chip cut">${esc(aname(id))}</span> ${esc(pname(ANTI[id].from))} → <b>${esc(pname(ANTI[id].to))}</b>. ${esc(X.antimarkers[id].broken)}</p>`).join("");
  const note = c.own ? "" : !found.some((k) => speaks(c, k)) ? txt("card.blind") : c.res.order[0] !== c.p && c.res.order[0] !== c.e ? txt("card.pull", { name: pname(c.res.order[0]) }) : "";
  return `<div class="clues"><ul>${found.map(row).join("")}</ul>${anti}${note ? `<p>${esc(note)}</p>` : ""}</div>`;
}
// One real input drawn the way it looks: cells for an array, a grid for a grid.
function exampleOf(n) {
  if (D.tests[n].methods) return null;
  const fits = readCases(D.tests[n].cases).filter((x) => !x.bad && x.args.every((v) => js(v).length < 40 && (!Array.isArray(v) || v.length < 11)));
  return fits.sort((x, y) => js(y.args).length - js(x.args).length)[0]?.args ?? null;
}
function drawInput(kind, value) {
  const box = (v) => `<div class="cell">${num(typeof v === "string" ? v : js(v))}</div>`;
  if (value === undefined) return "";
  if (kind === "grid") return `<div class="gridv small" style="grid-template-columns:repeat(${value[0].length},minmax(0,1fr))">${value.flat().map(box).join("")}</div>`;
  if (kind === "array" || kind === "string") return `<div class="cells bare">${[...value].map(box).join("")}</div>`;
  if (kind === "number") return `<div class="cells bare">${box(value)}</div>`;
  return `<pre>${num(js(value))}</pre>`;
}
function formBody(n) {
  const name = formOf(n), f = D.freedom[n], view = D.views[n];
  const test = f?.order === true ? (name === "sorted" ? txt("form.free") : "") : f?.order ? txt("form.fixed", { a: inside(f.order[0]), x: js(f.order[1]), b: inside(f.order[2]), y: js(f.order[3]) }) : "";
  return [view ? `<div class="turn"><p class="small soft">${esc(txt("form.input"))}</p><pre>${num(view[0])}</pre><p class="small soft">${esc(txt("form.became"))}</p><pre class="done">${num(view[1])}</pre></div>` : "", `<p>${esc(X.shapes[name].when)} ${esc(X.shapes[name].gives)}</p>${test ? `<p class="small">${rich(test.replace(/-(?=\d)/g, "−"))}</p>` : ""}`];
}
// Every value a condition can take, with the problems that take it. This is where the family repeats itself.
function knobBody(n, knob) {
  const r = D.recipes[n], names = namesIn(n);
  return listOf(Object.keys(D.engines[r.engine].knobs[knob]).map((v) => ({ on: v === r.knobs[knob], name: kvalue(r.engine, knob, v, names), lcs: ONE.filter((m) => D.recipes[m].engine === r.engine && D.recipes[m].knobs[knob] === v).sort((a, b) => a - b), now: n })));
}
// [what is always seen, what waits in the hints]
const bodies = {
  pattern(c) {
    if (c.own) return [`<p><b>${esc(X.patterns[c.p].check)}</b></p>`, `<p>${esc(X.patterns[c.p].gist)}.</p>${cluesOf(c)}`];
    const why = X.recipes[c.n] && c.r ? `<b>${esc(X.patterns[c.e].check)}</b> ${esc(X.recipes[c.n])}` : num(X.problems[c.n]);
    return ["", `<p>${why}</p>${c.r && c.p !== c.e ? `<p>${esc(txt("card.engine", { name: pname(c.e) }))}</p>` : ""}${cluesOf(c)}`];
  },
  time(c) {
    const t = speedOf(c.text), says = !t ? txt("look.nolimit") : t.said ? txt("look.demand", { name: AX().speeds[t.row].name }) : txt("look.limit", { n: t.n.toLocaleString(U.lang), name: AX().speeds[t.row].name });
    const legend = c.f?.letters.filter((x) => x !== "n" || c.f.letters.length > 1).map((x) => `<b>${x}</b> ${esc(AX().letters[x])}`).join(", ");
    return [`<p>${esc(says)}</p>${c.f ? `<p>${esc(txt("look.solution"))} <b>${esc(c.f.time)}</b>${legend ? `. <span class="small">${legend}.</span>` : "."}</p>` : ""}`, c.f ? `${c.r ? `<p>${esc(X.outline[c.e].cost)}</p>` : ""}${t && !t.said && t.row !== c.f.fast ? `<p>${esc(Object.keys(A.time).indexOf(c.f.fast) < Object.keys(A.time).indexOf(t.row) ? txt("look.listing") : txt("look.loose"))}</p>` : ""}` : ""];
  },
  data(c) {
    const kinds = [...new Set(dataOf(c))], args = c.f && exampleOf(c.n);
    const given = c.f ? `<div class="given">${c.f.data.map(([name, kind, words], i) => `<div><p><code>${esc(name)}</code> <b>${esc(fill(AX().kinds[kind], { n: 1 }))}</b></p>${args ? drawInput(kind, args[i]) : ""}</div>`).join("")}</div>` : "";
    const means = `<ul class="axis">${kinds.map((k) => `<li><b>${esc(fill(AX().kinds[k], { n: 1 }))}</b><p class="small">${esc(AX().means[k])}</p></li>`).join("")}</ul>`;
    const from = c.f ? `<ul>${c.f.data.map(([name, , words]) => `<li><code>${esc(name)}</code> ${esc(txt("look.from", { words }))}</li>`).join("")}</ul>` : "", [view, words] = c.f ? formBody(c.n) : ["", ""];
    return [given + (c.f ? `<h3>${esc(txt("look.form", { name: X.shapes[formOf(c.n)].name }))}</h3>${view}` : ""), `${from}${words}<h3>${esc(txt("look.means"))}</h3>${means}`];
  },
  loops(c) {
    if (c.own) return c.e ? [bones(c.near.find((n) => D.recipes[n]), (k) => c.read[k]?.value === D.recipes[c.near.find((n) => D.recipes[n])].knobs[k]), `<p>${esc(X.outline[c.e].cost)}</p>`] : ["", ""];
    if (c.r) return [bones(c.n), `<p>${esc(X.outline[c.e].cost)}</p>`];
    return [c.f.bones ? `<ol class="bones">${c.f.bones.map(([d, kind, line]) => boneRow(d, kind, `<code>${esc(line.replace(/:$/, ""))}</code>`)).join("")}</ol>` : c.f.loops ? "" : `<p>${esc(txt("look.class"))}</p>`, ""];
  },
  cond(c) {
    if (c.own) return [c.e ? `<ul class="axis">${Object.entries(D.engines[c.e].knobs).map(([k, values]) => { const got = c.read[k]; return `<li${got?.how === "phrase" ? ' class="on"' : ""}><span class="small soft">${esc(kname(c.e, k))}</span><br><b>${esc(got ? kvalue(c.e, k, got.value) : txt("look.choose"))}</b><p class="small">${esc(got?.at ? txt("card.words", { words: c.text.slice(...got.at[0]) }) : got ? txt("look.usual") : Object.keys(values).map((v) => kvalue(c.e, k, v)).join("; "))}</p></li>`; }).join("")}</ul>` : "", ""];
    if (!c.r) return ["", `<p>${esc(X.recipes[c.n] ?? txt("look.ownway"))}</p>`];
    return [`${bones(c.n, (k) => k !== O.knob, O.knob)}<div class="conds">${asksOf(c.n).map((k) => {
      const words = wordsOf(c, k).map((w) => c.text.slice(w.a, w.b));
      return `<details data-knob="${k}"${O.knob === k ? " open" : ""}><summary><span class="small soft">${esc(kname(c.e, k))}</span><b>${esc(kvalue(c.e, k, c.r.knobs[k], namesIn(c.n)))}</b>${badges(alone(c.r, k), codeOf(c.r).some(([line, , all]) => owners(c.r, all).includes(k) && byHeart(c.e, line)))}</summary><p>${esc(words.length ? txt("card.words", { words: words.join(" … ") }) : c.s.read[k]?.how === "needs" ? txt("card.follows") : txt("card.silent"))}</p><p class="small soft">${esc(txt("look.variants"))}</p>${knobBody(c.n, k)}${tools(`${c.n}-cond-${k}`)}</details>`;
    }).join("")}</div>`, ""];
  },
  sub(c) {
    const parts = c.n && (D.recipes[c.n] || D.exceptions[c.n]).parts?.filter((x) => byLc[x]);
    return [(c.f && AX().smaller[c.n] ? `<p class="big">${num(AX().smaller[c.n])}</p>` : "") + (parts?.length ? `<p>${esc(txt("look.inside"))} ${[...new Set(parts)].map((n) => `<a href="#${n}">${n}. ${esc(byLc[n].title)}</a>`).join(", ")}</p>` : ""), ""];
  },
  cache(c) {
    if (!c.f) return ["", ""];
    const { code, uses } = D.walks[c.n], lines = code.split("\n"), row = (name, list) => (list.length ? `<div><dt>${esc(name)}</dt><dd>${[...new Set(list.map((n) => lines[n - 1].trim()))].slice(0, 3).map((line) => `<code>${esc(line)}</code>`).join("")}</dd></div>` : "");
    return [`<p class="big">${num(AX().keeps[c.n])}</p>` + (c.f.struct[0] === "few" ? "" : `<dl class="uses">${row(txt("marks.put"), uses.put)}${row(txt("marks.ask"), uses.ask)}${row(txt("marks.drop"), uses.drop)}</dl>`), ""];
  },
  struct: (c) => ["", c.f ? listOf(c.f.struct.map((k) => ({ on: true, name: AX().structs[k].name, sub: AX().structs[k].when }))) : ""],
};
// What else the answer could be. A known problem shows only its own answer; the full choice helps where nobody knows it yet: your own statement.
function tableOf(c, axis) {
  if (axis === "pattern") {
    const rest = [...new Set(Object.keys(c.res.found).flatMap((k) => M[k].for))].filter((p) => p !== c.p && serves[p] !== c.e).slice(0, 4);
    return rest.length ? `<h3>${esc(txt("look.rivals"))}</h3>${listOf(rest.map((p) => ({ name: pname(p), sub: X.patterns[p].check })))}` : "";
  }
  if (!c.own) return "";
  if (axis === "time") return listOf(Object.keys(A.time).map((k) => ({ on: k === speedOf(c.text)?.row, name: AX().speeds[k].name, sub: AX().speeds[k].when })));
  if (SORTS[axis]) return listOf((axis === "struct" ? A.struct : Object.keys(A[axis])).map((k) => ({ on: k === kindOf(c, axis), name: AX()[SORTS[axis]][k].name, sub: AX()[SORTS[axis]][k].when })));
  return "";
}
const bigOf = (c, axis) => (axis === "sub" || axis === "cache" ? AX()[SORTS[axis]][kindOf(c, axis)]?.name ?? txt("look.unsaid") : valueOf(c, axis));
function lookAt(c, axis) {
  if (c.own && !c.text.trim()) return `<p class="soft">${esc(txt("look.empty"))}</p>`;
  const words = said(c, marksOf(c, axis, O.knob)), lost = !c.p && axis !== "time" && axis !== "data";
  const head = (value) => `<div class="axis-head"><img src="${src(axis === "pattern" && c.p ? c.p : axis === "pattern" ? "pens" : axis)}" alt=""><div><p class="small soft">${esc(AX()[axis].ask)}</p><h2>${esc(value)}</h2></div></div>${c.own ? "" : tools(`${c.n}-${axis}`)}`;
  if (lost) return head(txt("look.lost")) + `<p>${esc(txt("look.lostwhy"))}</p>`;
  const live = walks(c, axis) ? `<section class="walk" id="o-walk"></section>` : "";
  const tips = (inside) => (inside ? `<details class="tips" data-tips${U.tips ? " open" : ""}><summary>${esc(txt("look.tips"))}</summary>${U.tips ? inside : ""}</details>` : "");
  if (axis === "code") return head(valueOf(c, axis)) + (c.own ? "" : tips(`${c.r && !O.learn ? `<p>${esc(txt("one.hint"))}</p>` : ""}${c.r ? `<div id="o-legend"></div>` : legend(false, D.code[U.prog].keys[c.n], "")}`)) + (c.r ? `<div>${progPick()}</div>${live}` : `<div class="codehead">${progPick()}</div>${live}<pre class="plain">${c.own ? esc(code(c.p)) : D.code[U.prog].solutions[c.n].trim().split("\n").map((line) => `<span class="ln${signs(false, byHeart(c.n, line))}">${esc(line)}\n</span>`).join("")}</pre>${c.own ? "" : `<p class="small"><a href="#syntax-${c.n}">${esc(txt("syntax.link"))}</a></p>`}${c.own ? "" : `<p><a class="btn" href="#solve-${c.n}">${esc(txt("look.write"))}</a></p>`}`);
  if (axis === "swap") return head(valueOf(c, axis)) + tips(`<p>${esc(AX().swap.how)}</p>`) + `<div>${progPick()}</div>`;
  const hint = `<p>${esc(words.length ? txt("look.words", { words: quotes(words) }) : (axis === "sub" || axis === "cache") && !kindOf(c, axis) ? txt("look.varied") : txt("look.silent"))}</p>`, [shown, kept] = bodies[axis](c);
  return `${head(bigOf(c, axis))}${c.own ? `<p class="small soft">${esc(txt("look.guess", { first: pct(full[0]), three: pct(full[1]) }))}</p>` : ""}
    ${tips(`${hint}${kept}<h3>${esc(txt("look.how"))}</h3><p>${esc(AX()[axis].how)}</p>${O.learn ? "" : tableOf(c, axis)}`)}
    ${live}${shown}${axis === "pattern" ? `<details class="whole"${O.how ? " open" : ""} data-how><summary><b>${esc(txt("study.works"))}</b></summary>${stepsHow(c.p)}</details>
    <p><a class="btn main" href="#p-${c.p}">${esc(txt("look.page", { name: pname(c.p) }))}</a></p>${c.n && !c.own ? conceptList([c.n]) : ""}${c.n && !c.own && movesOf([c.n]).length ? `<section class="how"><h3>${esc(txt("moves.here"))}</h3>${moveLinks([c.n])}</section>` : ""}` : ""}`;
}
// The whole player stands with the code. One more tab shows only what the solution keeps: the cache, or the structure when there is no cache.
// It is always the Python solution: only Python can be stopped on every line.
const TRACER = Object.keys(D.code).find((name) => D.code[name].trace);
const keptOn = ({ cache, struct }) => (cache !== "few" ? "cache" : struct[0] !== "few" ? "struct" : "");
const walks = (c, axis) => c.f && !c.own && !O.swap && ["code", keptOn(c.f)].includes(axis) && D.walks[c.n].runs.length > 0;
const runnerOf = (name) => (O.runner[name] ??= makeRunner(D.code[name].engine, D.code[name].run + "\n" + D.code[name].trace));
function drawWalk(c, axis) {
  const { code, marks, runs } = D.walks[c.n], kinds = Object.fromEntries(c.f.data.map(([name, kind]) => [name, kind])), keep = O.walk?.n === c.n ? O.walk : (clearInterval(O.walk?.timer), O.walk = { n: c.n, f: 0 });
  const spec = D.tests[c.n], lines = code.split("\n");
  // The line that has just run lights up in the code.
  const line = (at) => {
    if (axis === "code" && U.prog === TRACER) {
      const list = [...(c.r ? $("o-code") : $("o-axis").querySelector("pre.plain")).querySelectorAll(".ln")];
      list.forEach((el, i) => el.classList.toggle("now", i === at - 1));
    }
  };
  // First the answers of all the inputs, then every run line by line. got of a ready run is the right answer.
  const ask = async (source, list, say) => {
    if (O.stage) return null;
    const runner = runnerOf(TRACER), tell = (stage) => say(stage === "loading" ? txt("solve.loading", { name: D.code[TRACER].name }) : txt("solve.running"));
    const failed = (done) => ({ error: done.error ?? (done.slow ? txt("solve.slow", { n: done.slow }) : txt("solve.failed", { name: D.code[TRACER].name })) });
    const checked = await runner.run(source, spec, list.map((r) => ("got" in r ? { args: r.args, want: r.got } : { args: r.args })), code, tell);
    if (!checked.rows) return failed(checked);
    const out = { runs: [], marks: {} };
    for (const [i, { args }] of list.entries()) {
      const done = await runner.trace(source, spec, args, tell), { ok, want, error } = checked.rows[i];
      if (!done.frames) return failed(done);
      out.marks = done.marks;
      out.runs.push({ args, frames: done.frames.length ? done.frames : [[1, {}, [], null, [], null]], got: done.got, ok, want, ...(done.error || error ? { error: done.error || error } : {}) });
    }
    return out;
  };
  const climb = D.ladder[c.n].steps, text = (list) => list.slice(0, 3).map((l) => `<code>${esc(lines[l - 1].trim())}</code>`).join(" ");
  const need = (i) => {
    if (!i) return esc(txt("walk.least"));
    const before = climb.slice(0, i).flatMap((s) => s.lines), fresh = climb[i].lines.filter((l) => !before.includes(l));
    return `${esc(fresh.length ? txt("walk.fresh") : txt("walk.exact"))} ${text(fresh.length ? fresh : climb[i].lines)}`;
  };
  const draft = (text) => (text === undefined ? store.get("edit." + c.n, "") : store.set("edit." + c.n, text));
  walker($("o-walk"), { code, marks, kinds, climb: D.walks[c.n].climb, runs, calls: !!spec.class }, { keep, light: axis !== "code", line, ask, need, draft, moved: unpick, below: axis === "code" && U.prog === TRACER });
}
// Concepts: what to understand before the problem, each with the smallest run. One is open at a time.
const conceptsOf = (list) => Object.keys(D.concepts).filter((id) => D.concepts[id].lcs.some((n) => list.includes(n)));
const conceptList = (list, named) => {
  const ids = conceptsOf(list);
  return ids.length ? `<section class="how"><h3>${esc(txt("basics.title"))}</h3><div class="basics">${ids.map((id) => {
    const { needs, lcs } = D.concepts[id], rest = lcs.filter((n) => !list.includes(n)).slice(0, 6);
    return `<details name="concept"${named ? ` id="concept-${id}"` : ""} data-concept="${id}"${O.concept === id ? " open" : ""}><summary><b>${esc(X.concepts[id].name)}</b></summary><p class="small soft">${esc(X.concepts[id].idea)}</p>${tools("concept-" + id)}<section class="walk"></section>${needs.length ? `<p class="small soft">${esc(txt("basics.needs", { list: needs.map((x) => X.concepts[x].name) }))}</p>` : ""}${rest.length ? `<p class="small soft">${esc(txt("basics.also"))} ${rest.map((n) => `<a href="#${n}" title="${esc(byLc[n].title)}">${n}</a>`).join(", ")}</p>` : ""}</details>`;
  }).join("")}</div></section>` : "";
};
const C = {};                                                    // where every small run has stopped
function drawConcept(box) {
  const { code, marks, args, runs } = D.concepts[box.dataset.concept], kinds = Object.fromEntries(args.map((a) => a.split(": ")).map(([name, type]) => [name, type === "int[][]" ? "grid" : type]));
  if (box.open) walker(box.querySelector(".walk"), { code, marks, kinds, runs, whole: true }, { keep: (C[box.dataset.concept] ??= { run: 0, f: 0 }) });
}
// A toggle does not bubble, so it is caught on the way down.
document.addEventListener("toggle", (e) => {
  if ("how" in (e.target.dataset ?? {})) O.how = e.target.open;
  if ("tips" in (e.target.dataset ?? {}) && e.target.open !== U.tips) {       // one switch for every axis and for the player
    store.set("tips", (U.tips = e.target.open) ? 1 : "");
    drawOne();
    $("o-axis").querySelector("[data-tips] summary")?.focus({ preventScroll: true });
  }
  if (e.target.open && e.target.id && e.target.closest("#moves, #concepts") && $("v-patterns").classList.contains("on")) setHash(e.target.id);
  if (!e.target.dataset?.concept) return;
  if (e.target.open) O.concept = e.target.dataset.concept; else if (O.concept === e.target.dataset.concept) O.concept = "";
  drawConcept(e.target);
}, true);
// Every axis has its own color, on the tile and on the words. The pattern keeps the color of its family.
const axisInk = (c, axis) => (axis === "pattern" && c.p ? ink(c.p) : `ax-${axis}`);
function drawPick(c, asking) {
  const L = O.learn, axis = asking ? "" : O.axis, done = c.own ? [] : doneIn(c.n);
  $("o-pick").hidden = !!L;
  $("o-own").hidden = !O.own || !!L;
  $("o-mine").textContent = O.own ? txt("look.back") : txt("look.own");
  $("o-problem").hidden = O.own;
  $("o-other").hidden = O.own;
  $("o-problem").innerHTML = ALL.map((n) => `<option value="${n}"${n === O.lc ? " selected" : ""}>${n}. ${esc(byLc[n].title)}</option>`).join("");
  $("o-lesson").innerHTML = L ? lessonHead() : "";
  $("v-one").firstElementChild.className = `wrap one ${asking ? cardInk(c) : axisInk(c, axis)}`;
  // Other sites show the answer, so a check has no links to them.
  $("o-sites").innerHTML = c.own || asking ? "" : Object.keys(D.sites).filter((id) => !D.sites[id].without?.includes(+c.n)).map((id) => `<span><a href="${siteUrl(id, c.n)}" title="${esc(X.sites[id].what)}" target="_blank" rel="noopener">${esc(D.sites[id].name)}</a></span>`).join("");
  $("o-sheet").innerHTML = asking ? cardSheet(c) : marked(c.text, marksOf(c, axis, O.knob));
  $("o-tiles").classList.toggle("walking", !!L?.walk);
  $("o-tiles").innerHTML = asking ? "" : L ? walkTabs(c) : (c.own ? "" : stateOf(c.n)) + `<div class="tiles">` + A.list.filter((k) => k !== "swap" || (!c.own && swapsOf(c.n).length)).map((k) => `<button class="axis-tile ${axisInk(c, k)}${done.includes(k) ? " kept" : ""}" data-axis="${k}" aria-pressed="${k === axis}"><img src="${src(k === "pattern" ? c.p || "pens" : k)}" alt=""><span><span class="small soft">${esc(AX()[k].name)}</span><b>${esc(valueOf(c, k))}</b></span></button>`).join("") + "</div>";
  $("o-axis").innerHTML = asking ? "" : lookAt(c, axis);
  $("o-card").innerHTML = asking ? cardOf(c) : "";
  $("o-next").innerHTML = L ? lessonNext(asking) : "";
  drawKept();
}
$("o-tiles").addEventListener("click", (e) => {
  const b = e.target.closest("[data-axis]");
  if (!b) return;
  setOne({ axis: b.dataset.axis, knob: "", swap: "", on: null });
  $("o-tiles").querySelector(`[data-axis="${b.dataset.axis}"]`).focus({ preventScroll: true });
});
// A condition opens alone and lights only its own words.
$("o-axis").addEventListener("click", (e) => {
  const box = e.target.closest("summary")?.closest("[data-knob]");
  if (!box) return;
  e.preventDefault();
  setOne({ knob: O.knob === box.dataset.knob ? "" : box.dataset.knob });
  $("o-axis").querySelector(`[data-knob="${box.dataset.knob}"] summary`).focus({ preventScroll: true });
});
$("o-mine").addEventListener("click", () => { setOne({ own: !O.own, axis: ["code", "swap"].includes(O.axis) ? "pattern" : O.axis, knob: "", swap: "", on: null }); if (O.own) $("o-own").focus(); });
$("o-own").value = O.text;
$("o-own").addEventListener("input", (e) => { store.set("own", e.target.value); setOne({ text: e.target.value }); });
$("o-other").addEventListener("click", () => { location.hash = addressOf(D.path[(D.path.indexOf(O.lc) + 1) % D.path.length], calm()); });

/* ---------- learning shows every problem step by step and keeps the place. A check asks, and what you forgot comes back sooner ---------- */
const ownOf = (p) => D.path.filter((n) => byLc[n].main === p);
const MAIN = Object.fromEntries(D.path.map((n) => [n, byLc[n].main]));
const today = () => dayOf(new Date());
function planNow() {
  const old = store.get("learned", []);                          // before the plan there was only a list of what was done
  if (!store.get("plan", null) && old.length) store.set("plan", Object.fromEntries(old.filter((n) => byLc[n]).map((n) => [n, { box: 0, due: today() }])));
  const plan = store.get("plan", {}), place = store.get("place", null);
  if (place) {                                                   // the step used to be kept apart from the plan
    for (const { lc, axis } of Object.values(place)) if (byLc[lc] && !plan[lc] && walkSteps(lc).indexOf(axis) > 0) plan[lc] = { box: -1, due: today(), steps: walkSteps(lc).slice(0, walkSteps(lc).indexOf(axis)) };
    store.set("plan", plan);
    store.set("place", null);
  }
  return plan;
}
const lessonAsks = () => !!O.learn && !O.learn.walk;
const walkSteps = (n) => ["pattern", "struct", ...(A.facts[n].loops ? ["loops"] : []), "cond", "code"];
const doneIn = (n, row = planNow()[n]) => (passed(row) ? walkSteps(n) : walkSteps(n).filter((x) => row?.steps?.includes(x)));
const listFor = (p) => (p === "path" ? D.path : ownOf(p));
const openStep = (n) => walkSteps(n).find((x) => !doneIn(n).includes(x)) ?? walkSteps(n)[0];
function stepDone() {
  const plan = planNow(), row = plan[O.lc];
  if (passed(row)) return;
  plan[O.lc] = { box: -1, due: today(), ...(row?.miss ? { miss: row.miss } : {}), steps: walkSteps(O.lc).filter((x) => x === O.axis || row?.steps?.includes(x)) };
  store.set("plan", plan);
}
function startWalk(p, n) {
  const list = listFor(p), lc = n || nextIn(list, planNow()) || list[0];
  O.learn = { p, list, i: list.indexOf(lc), walk: true };
  setOne({ lc, own: false, axis: openStep(lc) });
}
// The check goes over what is passed: what is due, or, when nothing is, what was not seen for the longest time.
function startCheck(p) {
  const plan = planNow(), due = sitting(D.path, plan, MAIN, today()).list, seen = D.path.filter((n) => passed(plan[n])).sort((a, b) => plan[a].due - plan[b].due).slice(0, SIZE);
  const list = p !== "day" ? [...ownOf(p)] : due.length ? due : seen;
  if (!list.length) { location.hash = "learn"; return; }
  // The first check after learning asks everything, the next ones ask less.
  O.learn = { p, list, i: 0, kind: Object.fromEntries(list.map((n) => [n, plan[n]?.box > 0 ? "again" : "new"])), graded: null };
  setOne({ lc: list[0], own: false, axis: "pattern" });
}
// The step of learning that explains what a question asks.
const stepFor = (n, axis) => (walkSteps(n).includes(axis) ? axis : { data: "struct", cache: "struct", loops: "cond" }[axis] ?? "pattern");
// One slip is fine. More, or a wrong pattern, and the problem is not passed any more: the steps with mistakes are learned again.
function grade() {
  const L = O.learn, steps = stepsOf(O.lc).filter((x) => x !== "steps"), right = steps.filter((x) => O.got[x] === rightOf(O.lc, x)), slips = steps.length - right.length + O.helped;
  const good = slips < 2 && (!steps.includes("pattern") || right.includes("pattern")), miss = [...new Set(steps.filter((x) => !right.includes(x)).map(axisOf))];
  const plan = planNow(), row = remember(plan[O.lc], L.p !== "day" && good ? null : good, today()), lost = [...new Set(miss.map((x) => stepFor(O.lc, x)))];
  plan[O.lc] = good ? { box: row.box, due: row.due, miss } : { ...row, miss, steps: lost.length ? walkSteps(O.lc).filter((x) => !lost.includes(x)) : [] };
  store.set("plan", plan);
  L.graded = { right: right.length, all: steps.length, good, days: row.due - today(), lost: walkSteps(O.lc).filter((x) => !plan[O.lc].steps?.includes(x)) };
}
const inDays = (n) => (n < 1 ? txt("learn.now") : n === 1 ? txt("learn.tomorrow") : txt("learn.days", { n }));
const dashes = (all, at, label) => `<div class="steps" role="img" aria-label="${esc(label)}">${Array.from({ length: all }, (_, k) => `<i class="${k < at ? "past" : k === at ? "now" : ""}"></i>`).join("")}</div>`;
function lessonHead() {
  const { p, list, i, kind, walk } = O.learn, name = p === "day" ? "" : p === "path" ? txt("learn.path") : pname(p), at = txt("learn.at", { n: i + 1, all: list.length });
  const top = `<p><a href="#learn">${esc(walk ? txt("learn.title") : txt("check.title"))}</a>${name ? ` / <b>${esc(name)}</b>` : ""}</p>`;
  if (!walk) return `${top}${dashes(list.length, i, at)}<h2>${O.lc}. ${esc(byLc[O.lc].title)}</h2><p>${esc(kind[O.lc] === "new" ? txt("check.new") : txt("check.again"))}</p>`;
  return `${top}<p class="small soft">${esc(at)}</p><h2>${O.lc}. ${esc(byLc[O.lc].title)}</h2>`;
}
// The steps of one problem: a press goes to any of them, the button under the text goes to the next one.
function walkTabs(c) {
  const steps = walkSteps(c.n), done = doneIn(c.n);
  return `<div class="walksteps">${steps.map((k, i) => `<button class="${axisInk(c, k)}" data-axis="${k}" aria-pressed="${k === O.axis}"><span>${done.includes(k) ? `<i role="img" aria-label="${esc(txt("learn.passed"))}">✓</i>` : i + 1}</span>${esc(AX()[k].name)}</button>`).join("")}</div><p class="small"><a href="#${c.n}">${esc(txt("learn.axes"))}</a></p>`;
}
// How far this problem is: its steps, and when the check comes.
function stateOf(n) {
  const row = planNow()[n], steps = walkSteps(n), done = doneIn(n, row), lost = row?.miss?.length && !passed(row);
  return `<div class="howfar"><div class="steps" aria-hidden="true">${steps.map((x) => `<i class="${done.includes(x) ? "past" : lost ? "lost" : ""}"></i>`).join("")}</div><p class="small"><span class="soft">${esc(passed(row) ? txt("learn.knows", { when: inDays(Math.max(0, row.due - today())) }) : lost ? txt("learn.lost", { list: steps.filter((x) => !done.includes(x)).map((x) => AX()[x].name) }) : txt("learn.steps", { n: done.length, all: steps.length }))}</span> <a href="#learn-${n}">${esc(passed(row) ? txt("learn.repeat") : done.length ? txt("learn.on") : txt("learn.take"))}</a></p></div>`;
}
const stepAfter = () => { const steps = walkSteps(O.lc), done = doneIn(O.lc), at = steps.indexOf(O.axis); return passed(planNow()[O.lc]) ? steps[at + 1] : [...steps.slice(at + 1), ...steps.slice(0, at)].find((x) => !done.includes(x)); };
function walkNext() {
  const to = stepAfter(), last = !nextIn(O.learn.list, planNow(), O.lc);
  return `<p class="tools"><button class="btn main" data-go-on>${esc(to ? txt("learn.step", { name: AX()[to].name }) : last ? txt("learn.finish") : txt("learn.next"))}</button></p>${to ? "" : `<p class="small soft">${esc(txt("learn.kept"))}</p>`}`;
}
function walkOn() {
  const L = O.learn, to = stepAfter();
  stepDone();
  if (to) { setOne({ axis: to, knob: "", swap: "", on: null }); return scrollTo(0, 0); }
  const plan = planNow();
  plan[O.lc] = remember(plan[O.lc], null, today());              // every step is done: tomorrow the problem comes to the check
  store.set("plan", plan);
  const next = nextIn(L.list, plan);
  if (!next) location.hash = L.p === "path" ? "learn" : "p-" + L.p;
  else if (L.p === "path") location.hash = "learn-" + next;
  else { startWalk(L.p, next); scrollTo(0, 0); }
}
function lessonNext(asking) {
  if (O.learn.walk) return walkNext();
  const { list, i, graded: g } = O.learn;
  if (!O.open && stepNow(subject())) return "";
  const note = g ? `<div class="note"><p><b>${esc(txt("check.score", { n: g.right, all: g.all }))}</b> ${esc(g.good ? txt("check.returns", { when: inDays(Math.max(0, g.days)) }) : txt("check.lost", { list: g.lost.map((x) => AX()[x].name) }))}</p>${g.good ? "" : `<p><a class="btn" href="#learn-${O.lc}">${esc(txt("check.relearn"))}</a></p>`}</div>` : "";
  return `${note}<p class="tools"><button class="btn main" data-go-on>${esc(i + 1 === list.length ? txt("learn.finish") : txt("learn.next"))}</button>${O.open ? "" : `<button class="btn flat" data-code>${esc(txt("card.code"))}</button>`}</p>`;
}
$("o-next").addEventListener("click", (e) => {
  if (e.target.closest("[data-code]")) return setOne({ open: true });
  if (!e.target.closest("[data-go-on]")) return;
  const L = O.learn;
  if (L.walk) return walkOn();
  if (L.i + 1 === L.list.length) { location.hash = L.p === "day" ? "learn" : "p-" + L.p; return; }
  L.i++;
  L.graded = null;
  setOne({ lc: L.list[L.i], axis: "pattern" });
  scrollTo(0, 0);
});
let wholePath = false;
function drawLearn() {
  $("learnpic").src = src("learn");
  const plan = planNow(), now = today(), met = D.path.filter((n) => passed(plan[n])), place = nextIn(D.path, plan), at = D.path.indexOf(place), { due } = sitting(D.path, plan, MAIN, now), level = LEVELS();
  const step = place && doneIn(place).length ? txt("learn.stopped", { name: AX()[openStep(place)].name }) : "";
  $("today").innerHTML = `${place ? `<p class="stop"><span class="small soft">${esc(txt("learn.at", { n: at + 1, all: D.path.length }))}${step ? `. ${esc(step)}` : ""}</span><b>${place}. ${esc(byLc[place].title)}</b></p><p class="tools"><a class="btn main" href="#learn-${place}">${esc(met.length || step ? txt("learn.on") : txt("learn.start"))}</a></p>` : `<p style="margin-top:14px"><b>${esc(txt("learn.all"))}</b></p>`}${due ? `<p class="small"><a href="#check-day">${esc(txt("check.due", { n: due }))}</a></p>` : ""}`;
  $("check").innerHTML = due ? `<p>${esc(txt("check.due", { n: due }))}</p><p class="tools"><a class="btn" href="#check-day">${esc(txt("check.start"))}</a></p>`
    : `<p class="soft">${esc(met.length ? txt("check.rest", { when: inDays(Math.min(...met.map((n) => plan[n].due)) - now) }) : txt("check.none"))}</p>${met.length ? `<p class="tools"><a class="btn" href="#check-day">${esc(txt("check.early"))}</a></p>` : ""}`;
  const cards = Object.keys(cardsNow()).length, waiting = ready().length;
  $("mem").innerHTML = `<p class="${waiting ? "" : "soft"}">${esc(!cards ? txt("cards.none") : waiting ? txt("cards.due", { n: waiting }) : txt("cards.nothing"))}</p>${cards ? `<p class="tools"><a class="btn" href="#cards">${esc(waiting ? txt("cards.start") : txt("cards.all"))}</a></p>` : ""}`;
  drawCopy();
  const from = Math.min(Math.max(0, at - 2), D.path.length - 8), rows = wholePath ? D.path : D.path.slice(from, from + 8);
  $("path").innerHTML = `<p class="small soft">${esc(txt("learn.met", { n: met.length, all: D.path.length }))}</p><div class="steps whole" aria-hidden="true">${D.path.map((n) => `<i class="${n === place ? "now " : ""}${passed(plan[n]) ? "past" : plan[n]?.miss?.length ? "lost" : ""}"></i>`).join("")}</div><ol class="path">${rows.map((n) => `<li value="${D.path.indexOf(n) + 1}" class="${ink(MAIN[n])}${n === place ? " here" : passed(plan[n]) ? " past" : ""}"${n === place ? ' aria-current="step"' : ""}><span class="nth">${passed(plan[n]) ? `<span role="img" aria-label="${esc(txt("learn.passed"))}">✓</span>` : D.path.indexOf(n) + 1}</span><img src="${src(MAIN[n])}" alt=""><span><a href="#learn-${n}">${esc(byLc[n].title)}</a><span class="small soft">LeetCode ${n}, ${esc(pname(MAIN[n]))}${!passed(plan[n]) && plan[n] ? "." : ","} ${esc(passed(plan[n]) ? txt("learn.review", { when: inDays(Math.max(0, plan[n].due - now)) }) : plan[n]?.miss?.length ? txt("learn.lost", { list: walkSteps(n).filter((x) => !doneIn(n).includes(x)).map((x) => AX()[x].name) }) : doneIn(n).length ? txt("learn.steps", { n: doneIn(n).length, all: walkSteps(n).length }) : level[byLc[n].level])}</span></span></li>`).join("")}</ol>
    <p class="tools"><button class="btn flat" data-path>${esc(wholePath ? txt("learn.less") : txt("learn.more", { n: D.path.length }))}</button>${emptyCopy(progressNow()) ? "" : ` <button class="btn flat" data-reset="ask">${esc(txt("reset.ask"))}</button>`}</p><div id="l-reset" role="status"></div>`;
  $("bypattern").innerHTML = Object.keys(P).map((p) => { const own = ownOf(p), n = own.filter((x) => passed(plan[x])).length; return `<a class="tile ${ink(p)}" href="#learn-${p}">${pic(p)}<span>${esc(pname(p))}</span><span class="small soft">${esc(txt("learn.done", { n, all: own.length }))}</span></a>`; }).join("");
}
$("path").addEventListener("click", (e) => {
  if (e.target.closest("[data-path]")) { wholePath = !wholePath; return drawLearn(); }
  const b = e.target.closest("[data-reset]"), button = (what, name, main) => `<button class="btn${main ? " main" : ""}" data-reset="${what}">${esc(name)}</button>`;
  if (!b) return;
  const what = b.dataset.reset, say = (text, buttons) => { $("l-reset").innerHTML = text ? `<div class="note"><p>${esc(text)}</p><p class="tools">${buttons}</p></div>` : ""; $("l-reset").querySelector("button")?.focus({ preventScroll: true }); };
  if (what === "ask") return say(txt("reset.sure"), button("yes", txt("reset.yes"), true) + button("no", txt("reset.no")));
  if (what === "no") return say("");
  if (what === "yes") {
    beforeReset = structuredClone(progressNow());
    putProgress({ plan: {}, cards: {}, code: {}, train: { done: {}, right: 0, total: 0, streak: 0, best: 0, mix: {} } });
    return say(txt("reset.done"), button("undo", txt("copy.undo")));
  }
  putProgress(beforeReset);
});
let beforeReset = null;                                          // until the page is closed everything can be put back


/* the questions of a lesson */
// In a check on one pattern the pattern is known, so it asks what changes. The check of the day asks what to recognize, and less the second time.
function stepsOf(n) {
  const knobs = D.recipes[n] ? asksOf(n).map((k) => "k-" + k) : [], loops = A.facts[n].loops ? ["loops"] : [], time = speedOf(byLc[n].text) ? ["time"] : [], steps = D.recipes[n] ? ["steps"] : [];
  if (O.learn.p !== "day") return [...loops, ...knobs, ...(knobs.length ? [] : ["sub"]), "cache", ...steps];
  return O.learn.kind[n] === "again" ? ["pattern", ...time, ...(knobs.length ? knobs : [...loops, "cache"])] : ["pattern", ...time, "form", ...loops, "sub", "cache", ...steps];
}
const axisOf = (step) => (step === "form" ? "data" : step.startsWith("k-") ? "cond" : step);
const knobIn = (step) => (step.startsWith("k-") ? step.slice(2) : "");
const rightOf = (n, step) => ({ pattern: () => byLc[n].main, time: () => speedOf(byLc[n].text).row, form: () => formOf(n), loops: () => A.facts[n].loops.join(), sub: () => A.facts[n].sub, cache: () => A.facts[n].cache, steps: () => "seen" })[step]?.() ?? D.recipes[n].knobs[knobIn(step)];
const turned = (list, by) => list.map((_, i) => list[(i + by) % list.length]);                        // the right answer must not always be the first
function optionsOf(c, step) {
  const { n, r } = c, right = rightOf(n, step), four = (all) => all.filter((v) => v === right || all.filter((x) => x !== right).slice(0, 3).includes(v));
  if (step === "pattern") {
    const kin = (p) => (c.e && serves[p] === c.e) || p === c.e || byLc[n].also.includes(p) || p === right;
    const rest = [...new Set([...Object.keys(c.res.found).flatMap((k) => M[k].for), ...c.res.order])].filter((p) => !kin(p)).slice(0, 3);
    return Object.keys(P).filter((p) => p === right || rest.includes(p)).map((p) => ({ v: p, label: pname(p), sub: X.patterns[p].check, pic: p }));
  }
  if (step === "time") return Object.keys(A.time).map((v) => ({ v, label: AX().speeds[v].name }));
  if (step === "sub" || step === "cache") return four(turned(Object.keys(A[step]), n % 4)).map((v) => ({ v, label: AX()[SORTS[step]][v].name }));
  if (step === "form") {                                        // only forms that surely do not fit: no phrase asks for them, and sorting loses the answer
    const hinted = (name) => new RegExp(D.shapes[name].re, "i").test(c.text), order = D.freedom[n]?.order;
    const rest = ["sorted", "arrows", "events", "cells"].filter((v) => v !== right && !hinted(v) && (v !== "sorted" || (order && order !== true)));
    return turned([...new Set([right, "as-is", ...rest])].slice(0, 4), n % 3).map((v) => ({ v, label: X.shapes[v].name }));
  }
  if (step === "loops") {
    const keys = [...new Set(ALL.filter((m) => A.facts[m].loops).map((m) => rightOf(m, "loops")))].sort(), at = Math.min(Math.max(0, keys.indexOf(right) - 1 - (n % 2)), keys.length - 4);
    return keys.slice(at, at + 4).map((v) => ({ v, label: loopsName(v) }));
  }
  return Object.keys(D.engines[r.engine].knobs[knobIn(step)]).map((v) => ({ v, label: kvalue(r.engine, knobIn(step), v, namesIn(n)) }));
}
const shownAs = (c, step, v) => (step === "steps" ? "" : step === "pattern" ? pname(v) : step === "time" ? AX().speeds[v].name : step === "form" ? X.shapes[v].name : step === "loops" ? loopsName(v) : step === "sub" || step === "cache" ? AX()[step + "s"][v].name : kvalue(c.e, knobIn(step), v, namesIn(c.n)));
function headOf(c, step) {
  if (step === "form") return [txt("card.form"), txt("card.formq")];
  if (step === "steps") return [txt("card.steps"), txt("card.stepsq")];
  if (!knobIn(step)) return [AX()[step].name, step === "time" ? txt("card.timeq") : AX()[step].ask];
  const asks = asksOf(c.n);
  return [txt("card.condition", { n: asks.indexOf(knobIn(step)) + 1, all: asks.length }), kname(c.e, knobIn(step))];
}
function answerOf(c, step) {
  const known = (k) => "k-" + k in O.got, knob = knobIn(step);
  if (step === "steps") return laddersOf(c.n);
  const words = said(c, marksOf(c, axisOf(step), knob)), hint = `<p>${esc(words.length ? txt("look.words", { words: quotes(words) }) : txt("look.silent"))}</p>`;
  const body = step === "form" ? formBody(c.n).reverse().join("") : knob ? knobBody(c.n, knob) : step === "loops" && O.learn.p !== "day" && c.r ? `${bones(c.n, known)}<p>${esc(X.outline[c.e].cost)}</p>` : bodies[step](c).join("");
  return hint + body + (O.got[step] === rightOf(c.n, step) ? "" : `<p class="note">${esc(AX()[axisOf(step)].how)}</p>`);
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
const stepNow = (c) => (O.open ? "" : stepsOf(c.n).find((x) => !(x in O.got)) || "");
const cardInk = (c) => {
  const step = O.hint ? stepNow(c) : O.last, axis = step && step !== "steps" ? axisOf(step) : "pattern";
  return axis !== "pattern" ? `ax-${axis}` : O.learn.p !== "day" || "pattern" in O.got ? ink(c.p) : "X";
};
// Before an answer the statement is bare. A hint lights the words of the question, an answer lights its own.
const cardSheet = (c) => { const step = O.hint ? stepNow(c) : O.last; return marked(c.text, step && step !== "steps" ? marksOf(c, axisOf(step), knobIn(step)) : []); };
function cardOf(c) {
  const steps = stepsOf(c.n), now = stepNow(c), known = (k) => "k-" + k in O.got;
  const done = (step) => {
    const right = rightOf(c.n, step), picked = O.got[step], [title, ask] = headOf(c, step);
    return `<details class="step"${step === O.last ? " open" : ""} data-step="${step}"><summary><span class="small soft">${esc(knobIn(step) ? ask : title)}</span> <b>${esc(shownAs(c, step, right))}</b></summary><div class="found">${
      step === "steps" ? "" : `<p><b>${esc(picked === right ? txt("card.right") : txt("card.differs", { picked: shownAs(c, step, picked) }))}</b></p>`}${answerOf(c, step)}</div></details>`;
  };
  const ask = (step) => {
    const [title, question] = headOf(c, step);
    return `<section class="step now" data-step="${step}">${c.r && "loops" in O.got && O.last !== "loops" && (knobIn(step) || step === "steps") ? bones(c.n, (k) => O.learn.p === "day" || known(k), knobIn(step)) : ""}<p class="small soft">${esc(title)}</p><h3>${esc(question)}</h3>${step === "steps" ? laddersOf(c.n) + `<p><button class="btn main" data-code>${esc(txt("card.code"))}</button></p>`
      : `<div class="options">${optionsOf(c, step).map((o) => `<button class="btn" data-pick="${o.v}">${o.pic ? `<img src="${src(o.pic)}" alt="">` : ""}<span><b>${esc(o.label)}</b>${o.sub ? `<span class="small">${esc(o.sub)}</span>` : ""}</span></button>`).join("")}</div>
      <p><button class="btn flat" data-hint${O.hint ? " disabled" : ""}>${esc(txt("card.hint"))}</button></p>${O.hint ? `<p>${esc(AX()[axisOf(step)].how)}</p>${said(c, marksOf(c, axisOf(step), knobIn(step))).length ? "" : `<p>${esc(txt("look.silent"))}</p>`}` : ""}`}</section>`;
  };
  if (O.open) for (const x of steps) O.got[x] ??= rightOf(c.n, x);
  const list = steps.filter((x) => x in O.got).map(done).join("");
  return O.open ? `<details class="whole"><summary><b>${esc(txt("card.title"))}</b></summary>${list}</details>${c.r ? "" : `<pre>${esc(D.code[U.prog].solutions[c.n])}</pre>`}` : list + (now ? ask(now) : "");
}
$("o-card").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if ("code" in b.dataset) { setOne({ open: true }); return scrollTo(0, 0); }
  if ("hint" in b.dataset) return setOne({ hint: true, helped: O.helped + 1 });
  const step = b.closest("[data-step]").dataset.step, card = $("o-card");
  O.got[step] = b.dataset.pick;
  if (stepsOf(O.lc).every((x) => x === "steps" || x in O.got)) grade();
  setOne({ last: step, hint: false });
  card.querySelector(`[data-step="${step}"]`).scrollIntoView({ block: innerWidth < 760 ? "start" : "nearest" });
  if (!e.detail) card.querySelector(".now button, .now summary")?.focus({ preventScroll: true });   // the keyboard goes on from the next question
});

/* ---------- syntax: the pieces of the language that the solutions use ---------- */
const Y = { scope: "", p: "", level: "", n: 0, ...store.get("syntax", {}) };
const LEVELS = () => ({ easy: txt("learn.easy"), medium: txt("learn.medium"), hard: txt("learn.hard") });
const shownCode = (n) => (D.recipes[n] ? assemble(D.code[U.prog].engines[D.recipes[n].engine], D.recipes[n].knobs, namesFor(D.engines[D.recipes[n].engine], D.recipes[n], D.tests[n], D.code[U.prog])).map(([line]) => line) : D.code[U.prog].solutions[n].trim().split("\n"));
const partsOf = (id, open) => { const parts = Object.entries(X.syntax.pieces[id][U.prog] ?? {}); return parts.length ? `<details${open ? " open" : ""}><summary>${esc(txt("syntax.parts"))}</summary><dl>${parts.map(([part, what]) => `<div><dt><code>${esc(part)}</code></dt><dd>${esc(what)}</dd></div>`).join("")}</dl></details>` : ""; };
function drawSyntax() {
  const pieces = D.code[U.prog].syntax, plan = planNow(), mine = D.path.filter((n) => passed(plan[n]));
  const list = Y.n ? [Y.n] : (Y.scope ? mine : D.path).filter((n) => (!Y.p || byLc[n].main === Y.p) && (!Y.level || byLc[n].level === Y.level));
  const option = (v, name, now) => `<option value="${v}"${String(v) === String(now) ? " selected" : ""}>${esc(name)}</option>`, pick = (key, label, options) => `<select data-y="${key}" aria-label="${esc(label)}">${options.join("")}</select>`;
  $("y-pick").innerHTML = `<div class="tools picks">${progPick()}${pick("scope", txt("syntax.which"), [option("", txt("syntax.all"), Y.scope), option("passed", txt("syntax.passed", { n: mine.length }), Y.scope)])}${
    pick("p", txt("syntax.pattern"), [option("", txt("syntax.pattern"), Y.p), ...Object.keys(P).map((p) => option(p, pname(p), Y.p))])}${
    pick("level", txt("syntax.level"), [option("", txt("syntax.level"), Y.level), ...Object.entries(LEVELS()).map(([v, name]) => option(v, name, Y.level))])}${
    pick("n", txt("syntax.one"), [option(0, txt("syntax.one"), Y.n), ...ALL.map((n) => option(n, `${n}. ${byLc[n].title}`, Y.n))])}</div>`;
  const codes = list.map((n) => [n, shownCode(n)]);
  const found = Object.keys(pieces).map((id) => { const re = new RegExp(pieces[id].re); return [id, codes.map(([n, lines]) => [n, lines.find((line) => re.test(line))]).filter(([, line]) => line)]; }).filter(([, at]) => at.length);
  // One problem has few pieces, so they stand taken apart at once.
  const one = list.length === 1;
  const card = ([id, at]) => `<article id="syntax-${id}"><h3>${esc(X.syntax.pieces[id].name)}</h3><p>${esc(X.syntax.pieces[id].what)}</p><pre>${esc(pieces[id].code.trim())}</pre><p class="small soft">${esc(txt("syntax.prints"))}</p><pre class="gives">${esc(pieces[id].gives.trim())}</pre>${partsOf(id, one)}${tools("syntax-" + id)}${one ? `<code class="seen">${esc(at[0][1].trim())}</code>` : `<p class="small soft">${esc(txt("syntax.where"))} ${at.slice(0, 8).map(([n]) => `<a href="#${n}" title="${esc(byLc[n].title)}">${n}</a>`).join(", ")}${at.length > 8 ? " …" : ""}</p>`}</article>`;
  $("y-list").innerHTML = !found.length ? `<p class="note">${esc(Y.scope && !mine.length ? txt("syntax.nopassed") : txt("syntax.none"))}</p>`
    : `<p class="small soft">${esc(txt("syntax.found", { n: found.length, all: Object.keys(pieces).length, m: list.length }))}</p>` + Object.keys(X.syntax.groups).map((g) => [g, found.filter(([id]) => pieces[id].group === g)]).filter(([, rows]) => rows.length).map(([g, rows]) => `<h2>${esc(X.syntax.groups[g])}</h2><div class="pieces">${rows.map(card).join("")}</div>`).join("");
}
$("y-pick").addEventListener("change", (e) => {
  const key = e.target.dataset.y;
  if (!key) return;
  // One problem is an answer of its own, the other filters step aside.
  Object.assign(Y, key === "n" ? { scope: "", p: "", level: "", n: +e.target.value } : { n: 0, [key]: e.target.value });
  store.set("syntax", Y);
  drawSyntax();
  $("y-pick").querySelector(`[data-y="${key}"]`).focus({ preventScroll: true });
});

/* ---------- memorizing: what the reader put aside comes back until it is known ---------- */
/*{{cards}}*/

/* ---------- a page of one pattern: what repeats and what changes ---------- */

function repeatsOf(p) {
  const own = ownOf(p), seen = Object.fromEntries(own.map((n) => [n, subject(n)]));
  const rows = Object.keys(M).filter((k) => M[k].for.includes(p)).map((k) => [k, own.filter((n) => k in seen[n].res.found)]).filter(([, list]) => list.length).sort((a, b) => b[1].length - a[1].length);
  // The words of the pattern come back, so they are in color. The words of the conditions change, so they are underlined. A word can be both.
  const both = (c) => {
    const line = c.text.split("\n")[0], said = clueMarks(c).filter((m) => !m.cls), vary = c.s?.words || [], inside = (list, i) => list.some((m) => i >= m.a && i < m.b);
    const cuts = [...new Set([0, line.length, ...[...said, ...vary].flatMap((m) => [m.a, m.b])])].filter((i) => i <= line.length).sort((x, y) => x - y);
    return cuts.slice(1).map((to, i) => { const at = cuts[i], part = esc(line.slice(at, to)), cls = [inside(said, at) && "back", inside(vary, at) && "vary"].filter(Boolean).join(" "); return cls ? `<span class="${cls}">${part}</span>` : part; }).join("");
  };
  return `<h2>${esc(txt("study.repeats"))}</h2><p class="lead">${esc(txt("study.repeatsnote"))}</p>
    ${rows.length ? `<div class="scroll"><table class="dotted"><tr><th>${esc(txt("study.sign"))}</th>${own.map((n) => `<th><a href="#${n}" title="${esc(byLc[n].title)}">${n}</a></th>`).join("")}</tr>${rows.map(([k, list]) => `<tr><td>${esc(mname(k))}</td>${own.map((n) => `<td>${list.includes(n) ? `<i title="${esc(c0(seen[n], k))}"></i>` : ""}</td>`).join("")}</tr>`).join("")}</table></div>` : ""}
    <div class="texts">${own.map((n) => `<article><h3><a href="#${n}">${n}. ${esc(byLc[n].title)}</a></h3><p class="sheet">${both(seen[n])}</p></article>`).join("")}</div>`;
}
const c0 = (c, k) => c.text.slice(...c.res.found[k][0]);
function variesOf(p) {
  const e = serves[p], own = e ? D.path.filter((n) => D.recipes[n]?.engine === e) : [];
  if (!own.length) return "";
  const at = own.includes(B.v) ? B.v : own[0], r = D.recipes[at], kit = D.code[U.prog], lines = assemble(kit.engines[e], r.knobs, namesFor(D.engines[e], r, D.tests[at], kit));
  const knobs = Object.entries(D.engines[e].knobs), words = Object.fromEntries(own.map((n) => [n, screen(n, null).words]));
  const row = (k, v) => {
    const list = own.filter((n) => D.recipes[n].knobs[k] === v);
    return `<li${list.includes(at) ? ' class="on"' : ""}><b>${esc(kvalue(e, k, v))}</b>${list.map((n) => { const w = words[n].filter((x) => x.knobs.includes(k)).map((x) => byLc[n].text.slice(x.a, x.b)); return `<p class="small"><a href="#${n}">${n}</a> ${w.length ? `<q>${esc(w.join(" … "))}</q>` : `<span class="soft">${esc(txt("study.nowords"))}</span>`}</p>`; }).join("")}</li>`;
  };
  return `<h2>${esc(txt("study.varies"))}</h2><p class="lead">${esc(txt("study.variesnote"))}</p>
    <div class="tools picks">${own.map((n) => `<button class="btn flat" data-v="${n}" aria-pressed="${n === at}">${n}</button>`).join("")}${progPick()}</div>
    <div class="two"><div><h3>${at}. ${esc(byLc[at].title)}</h3><pre class="lines" style="margin-top:10px">${lines.map(([line, , all]) => `<span class="ln${owners(r, all)[0] === "shared" ? " quiet" : " own"}${line ? "" : " gap"}">${esc(line)}\n</span>`).join("")}</pre></div>
    <div><h3>${esc(txt("study.bones"))}</h3>${bones(at, () => false)}<p class="small" style="margin-top:10px">${esc(X.outline[e].cost)}</p></div></div>
    <div class="knobcols">${knobs.map(([k, values]) => `<div><h3>${esc(kname(e, k))}</h3><ul class="axis">${Object.keys(values).map((v) => row(k, v)).join("")}</ul></div>`).join("")}</div>`;
}

/* ---------- a copy of the progress: save, share, give to an assistant, load on another device ---------- */
function progressNow() {
  const code = {};
  try { for (const key of Object.keys(localStorage)) { const k = key.replace(/^algorhythm\./, ""); if (k !== key && CODE.test(k) && store.get(k, "")) code[k] = store.get(k, ""); } } catch {}
  return { plan: planNow(), cards: cardsNow(), train: T.log, code };
}
const emptyCopy = ({ plan, cards, train, code }) => !Object.keys(plan).length && !Object.keys(cards).length && !train.total && !Object.keys(code).length;
const dateOf = (day) => new Date(day * 864e5).toISOString().slice(0, 10);
function copyText() {
  const now = progressNow(), { plan, train, code } = now, met = D.path.filter((n) => plan[n]?.box >= 0 || plan[n]?.miss?.length), mix = Object.entries(train.mix).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const kept = Object.entries(now.cards).filter(([id]) => faceOf(id));
  const wrote = Object.keys(code).filter((k) => k.startsWith("draft.")).map((k) => { const [, kit, n] = k.split("."); return `${n} (${D.code[kit]?.name || kit})`; });
  return [`# ${txt("copy.head", { date: dateOf(today()) })}`, txt("copy.about"), txt("copy.ask"), `## ${txt("learn.met", { n: met.filter((n) => passed(plan[n])).length, all: D.path.length })}`,
    met.map((n) => `- ${n}. ${byLc[n].title}: ${pname(MAIN[n])}, ${passed(plan[n]) ? txt("copy.row", { box: plan[n].box, date: dateOf(plan[n].due) }) : txt("copy.lost", { date: dateOf(plan[n].due) })}${plan[n].miss?.length ? `, ${txt("copy.miss", { list: plan[n].miss.filter((a) => AX()[a]).map((a) => AX()[a].name) })}` : ""}`).join("\n"),
    train.total ? txt("copy.train", { right: train.right, all: train.total }) + (mix.length ? " " + txt("copy.mix", { list: mix.map(([pair, n]) => `${pair.split(">").map(pname).join(" / ")} (${n})`) }) : "") : "",
    wrote.length ? txt("copy.wrote", { list: wrote }) : "", kept.length ? `## ${txt("cards.count", { n: kept.filter(([, row]) => knownCard(row)).length, all: kept.length })}\n\n${kept.map(([id, row]) => `- ${faceOf(id).name}: ${faceOf(id).ask} (${knownCard(row) ? txt("cards.known") : dateOf(row.due)})`).join("\n")}` : "", txt("copy.keep"), JSON.stringify({ algorhythm: 1, saved: dateOf(today()), ...now })].filter(Boolean).join("\n\n") + "\n";
}
function drawCopy() {
  const none = emptyCopy(progressNow()), last = store.get("copied", 0), ago = today() - last;
  for (const id of ["c-save", "c-copy", "c-share"]) $(id).disabled = none;
  $("c-share").hidden = !navigator.share;
  $("c-last").textContent = none ? txt("copy.none") : !last ? txt("copy.never") : txt("copy.last", { when: ago < 1 ? txt("learn.now") : txt("copy.ago", { n: ago }) });
}
const sayCopy = (text, undo) => { $("c-say").innerHTML = `<div class="note"><p>${esc(text)}</p>${undo ? `<p><button class="btn" data-undo>${esc(txt("copy.undo"))}</button></p>` : ""}</div>`; };
function copyMade(text) {
  store.set("copied", today());
  navigator.storage?.persist?.().catch(() => {});               // ask the browser not to clean the storage by itself
  drawCopy();
  sayCopy(text);
}
const copyName = () => `algorhythm-${dateOf(today())}.txt`;
$("c-save").addEventListener("click", () => {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([copyText()], { type: "text/plain" }));
  a.href = url;
  a.download = copyName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 6e4);
  copyMade(txt("copy.saved", { name: a.download }));
});
$("c-copy").addEventListener("click", () => navigator.clipboard.writeText(copyText()).then(() => copyMade(txt("copy.copied")), () => sayCopy(txt("copy.nocopy"))));
$("c-share").addEventListener("click", () => {
  const text = copyText(), files = [new File([text], copyName(), { type: "text/plain" })];
  navigator.share(navigator.canShare?.({ files }) ? { files } : { text }).then(() => copyMade(txt("copy.shared")), (e) => { if (e.name !== "AbortError") sayCopy(txt("copy.noshare")); });
});
let beforeCopy = null;
function putProgress({ plan, cards, train, code }) {
  store.set("plan", plan);
  store.set("cards", cards);
  store.set("train", T.log = train);
  for (const [key, text] of Object.entries(code)) store.set(key, text);
  drawLearn();
}
function loadCopy(text) {
  const theirs = readCopy(text, D.path, Object.keys(P));
  if (!theirs) return sayCopy(txt("copy.bad"));
  const mine = structuredClone(progressNow()), all = joinCopy(mine, theirs);
  beforeCopy = all.took ? { ...mine, code: { ...Object.fromEntries(Object.keys(all.code).map((k) => [k, ""])), ...mine.code } } : null;
  if (all.took) putProgress(all);
  $("c-text").value = "";
  sayCopy([all.took ? txt("copy.loaded", { n: Object.values(all.plan).filter(passed).length, all: D.path.length }) : txt("copy.same"), all.kept ? txt("copy.kept", { n: all.kept }) : ""].join(" ").trim(), !!all.took);
}
$("c-go").addEventListener("click", () => loadCopy($("c-text").value));
$("c-file").addEventListener("change", async (e) => {
  const [file] = e.target.files;
  if (!file) return;
  const text = file.size < 2e7 ? await file.text().catch(() => "") : "";
  e.target.value = "";                                           // the same file can be chosen again
  loadCopy(text);
});
$("c-say").addEventListener("click", (e) => {
  if (!e.target.closest("[data-undo]") || !beforeCopy) return;
  putProgress(beforeCopy);
  beforeCopy = null;
  sayCopy(txt("copy.undone"));
});

/* ---------- search: patterns, problems and phrases, from any page ---------- */
const plainly = (text) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s/g, " ");
let seekable = null;
// Every row has fields with a weight: the number and the name say more than a word in the statement.
function rowsOf() {
  const phrases = (p) => Object.keys(M).filter((k) => M[k].for.includes(p)).map(mname).join("; ");
  const named = (p) => `${pname(p)}; ${X.patterns[p].alias}`, level = LEVELS();
  const row = (kind, id, fields) => ({ kind, id, fields: fields.filter(([, text]) => text).map(([w, text]) => [w, plainly(text), text]) });
  const axes = (n) => { const c = subject(n); return A.list.filter((k) => !["code", "pattern", "swap"].includes(k)).map((k) => valueOf(c, k)).join("; "); };
  const ours = O.own;
  O.own = false;                                                                                    // subject() looks at the reader's text when it is on
  const out = [
    ...Object.keys(P).map((p) => row("pattern", p, [[9, pname(p)], [8, X.patterns[p].alias], [4, X.patterns[p].gist], [4, phrases(p)], [2, X.patterns[p].check]])),
    ...D.path.map((n) => row("problem", n, [[10, String(n)], [9, byLc[n].title], [6, named(byLc[n].main)], [5, axes(n)], [5, level[byLc[n].level]], [4, X.problems[n]], [3, byLc[n].text.split("\n")[0]]])),
    ...Object.keys(D.moves).map((m) => row("move", m, [[7, X.moves[m].name], [4, X.moves[m].idea], [3, X.moves[m].when]])),
    ...[...new Set(Object.values(P).flatMap((p) => p.lc))].filter((n) => !byLc[n] && D.links[n]).map((n) => row("far", n, [[10, String(n)], [8, D.links[n].replaceAll("-", " ")], [3, Object.keys(P).filter((p) => P[p].lc.includes(n)).map(named).join("; ")]])),
  ];
  O.own = ours;
  return out;
}
// A word counts from its start. A long one may have another ending, so "loops" finds "loop", and a Russian noun finds its cases.
function hitOf(text, word) {
  const at = (w) => { for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (!i || !/[\p{L}\p{N}]/u.test(text[i - 1])) return i; return -1; };
  const i = at(word);
  if (i >= 0) return { i, n: word.length, k: /[\p{L}\p{N}]/u.test(text[i + word.length] || " ") ? 0.8 : 1 };
  const stem = word.length > 3 && /^\p{L}+$/u.test(word) ? word.slice(0, word.length > 5 ? -2 : -1) : "", j = stem ? at(stem) : -1;
  return j >= 0 ? { i: j, n: stem.length, k: 0.5 } : null;
}
function seek(query) {
  seekable ??= rowsOf();
  const words = plainly(query).trim().split(" ").filter(Boolean), out = [];
  for (const row of seekable) {
    let score = 0, met = 0, best = null;
    for (const w of words) {
      const hits = row.fields.map(([weight, text], f) => { const h = hitOf(text, w); return h && { ...h, f, score: weight * h.k }; }).filter(Boolean).sort((a, b) => b.score - a.score);
      if (!hits.length) continue;
      met++; score += hits[0].score;
      if (!best || hits[0].f > best.f) best = hits[0];
    }
    // The words side by side are worth more than the same words apart.
    const whole = words.length > 1 && Math.max(0, ...row.fields.map(([weight, text]) => (hitOf(text, words.join(" "))?.k || 0) * weight));
    if (met) out.push({ ...row, met, score: score + whole * 2, best });
  }
  const most = Math.max(0, ...out.map((x) => x.met));                                               // all the words if any row has them all, else as many as possible
  return out.filter((x) => x.met === most && (most > 1 || words.length < 3)).sort((a, b) => b.score - a.score);
}
// The place that matched, with a few words around it, when the name does not show it.
function whyOf({ fields, best }) {
  const [, , text] = fields[best.f], a = Math.max(0, text.lastIndexOf(" ", Math.max(0, best.i - 24)) + 1), b = best.i + best.n, end = text.indexOf(" ", b + 34), z = end < 0 ? text.length : end;
  return `${a ? "… " : ""}${esc(text.slice(a, best.i))}<b>${esc(text.slice(best.i, b))}</b>${esc(text.slice(b, z))}${z < text.length ? " …" : ""}`;
}
function drawFound() {
  const query = $("seek").value, box = $("found");
  box.hidden = !query.trim();
  if (box.hidden) { box.innerHTML = ""; return; }
  const all = seek(query), part = (kind, title, most, show) => { const list = all.filter((x) => x.kind === kind).slice(0, most); return list.length ? `<h3>${esc(title)}</h3><ul>${list.map((x) => `<li>${show(x)}</li>`).join("")}</ul>` : ""; };
  // A problem found by another name of its pattern says the pattern, not the list of names.
  const line = (x, name) => {
    const own = x.kind === "problem" || x.kind === "far", why = x.best.f <= (own ? 1 : 0) ? "" : own && x.best.f === 2 ? esc(x.fields[2][2].split("; ").filter((_, i) => !(i % 2)).join(", ")) : whyOf(x);
    return `<span><b>${esc(name)}</b>${why ? `<span class="small soft">${why}</span>` : ""}</span>`;
  };
  const first = all[0]?.kind === "pattern" || !all.length;
  const patterns = part("pattern", txt("nav.patterns"), 4, (x) => `<a href="#p-${x.id}"><img src="${src(x.id)}" alt="">${line(x, pname(x.id))}</a>`);
  const problems = part("problem", txt("seek.problems"), 12, (x) => `<a href="#${x.id}"><span class="nth">${x.id}</span>${line(x, byLc[x.id].title)}</a>`);
  box.innerHTML = all.length
    ? (first ? patterns + problems : problems + patterns) + part("move", txt("moves.title"), 4, (x) => `<a href="#m-${x.id}"><span class="nth">→</span>${line(x, X.moves[x.id].name)}</a>`) + part("far", txt("seek.far"), 6, (x) => `<a href="${lc(x.id)}" target="_blank" rel="noopener"><span class="nth">${x.id}</span>${line(x, D.links[x.id].replaceAll("-", " "))}</a>`)
    : `<p>${esc(txt("seek.none"))}</p><p><button class="btn" data-own>${esc(txt("seek.own"))}</button></p>`;
}
function closeSeek() { $("seek").value = ""; drawFound(); }
$("seek").addEventListener("input", drawFound);
$("seek").addEventListener("focus", drawFound);
$("found").addEventListener("click", (e) => {
  if (e.target.closest("[data-own]")) {
    const text = $("seek").value;
    store.set("own", text);
    $("o-own").value = text;
    closeSeek();
    location.hash = "one";
    setTimeout(() => setOne({ own: true, text, axis: "pattern" }));
  } else if (e.target.closest("a")) closeSeek();
});
document.addEventListener("click", (e) => { if (!e.target.closest(".seek")) $("found").hidden = true; });
document.querySelector(".seek").addEventListener("keydown", (e) => {
  const list = [...$("found").querySelectorAll("a, button")], at = list.indexOf(document.activeElement);
  if (e.key === "Escape") { closeSeek(); $("seek").focus(); $("found").hidden = true; }
  else if (e.key === "Enter" && at < 0 && list.length) { e.preventDefault(); list[0].click(); $("seek").blur(); }
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); (list[at + (e.key === "ArrowDown" ? 1 : -1)] || $("seek")).focus(); }
});
document.addEventListener("keydown", (e) => { if (e.key === "/" && !e.target.closest("input, textarea, select")) { e.preventDefault(); $("seek").focus(); } });

/* ---------- routing ---------- */
// Every view of a problem has an address: the number, the tab, then the condition or the replaced word.
function spotOf(h) {
  const [, n, axis = "pattern", more = ""] = h.match(/^(\d+)(?:-([a-z]+)(?:-(.+))?)?$/) ?? [], lc = +n;
  if (!ALL.includes(lc) || !A.list.includes(axis) || (axis === "swap" && !swapsOf(lc).length)) return ALL.includes(lc) ? { lc, axis: "pattern", knob: "", swap: "" } : null;
  return { lc, axis, knob: axis === "cond" && D.recipes[lc] && asksOf(lc).includes(more) ? more : "", swap: axis === "swap" && swapsOf(lc).some((s) => s.id === more) ? more : "" };
}
const addressOf = (n, axis, more) => [n, ...(axis === "pattern" ? [] : [axis]), ...(more ? [more] : [])].join("-");
// The address follows the reader without filling the history of the browser.
const setHash = (h) => { if (location.hash !== "#" + h) try { history.replaceState(null, "", "#" + h); } catch {} };
function showAddress() {
  if (!routing && !O.learn && $("v-one").classList.contains("on")) setHash(O.own ? "one" : addressOf(O.lc, O.axis, O.knob || O.swap));
}
let routing = false;
function route() {
  routing = true;
  try { goTo(); } finally { routing = false; }
  showAddress();
  drawKept();
}
function goTo() {
  const h = location.hash.slice(1) || "one";
  let view = h;
  const [, kind, lesson] = h.match(/^(learn|check)-(.+)$/) || [];
  if (kind === "learn" && (P[lesson] || byLc[lesson])) { view = "one"; P[lesson] ? startWalk(lesson) : startWalk("path", +lesson); }
  else if (kind === "check" && (lesson === "day" || P[lesson])) { view = "one"; startCheck(lesson); }
  else if (O.learn) { O.learn = null; setOne({ lc: O.lc, axis: "pattern" }); }
  const place = spotOf(h), piece = h.startsWith("syntax-") && h.slice(7) in X.syntax.pieces;
  if (place) { view = "one"; setOne({ own: false, on: null, ...(place.lc === O.lc ? {} : { lc: place.lc }), ...place }); store.set("one", O.lc); }
  if (h.startsWith("p-") && P[h.slice(2)]) { view = "pattern"; B.p = B.at = h.slice(2); }
  const solve = h.startsWith("solve-"), n = h.slice(h.indexOf("-") + 1);
  if ((solve || h.startsWith("lc-")) && byLc[n]) { view = "read"; R.lc = +n; R.ownOn = false; R.sel = null; store.set("lc", R.lc); }
  const move = h.startsWith("m-") && D.moves[h.slice(2)];
  const basic = h.startsWith("concept-") && D.concepts[h.slice(8)];
  if (view === "map" || move || basic) view = "patterns";
  if (h.startsWith("syntax-") && byLc[n]) { view = "syntax"; Object.assign(Y, { scope: "", p: "", level: "", n: +n }); }
  if (piece) {
    view = "syntax"; Object.assign(Y, { scope: "", p: "", level: "", n: 0 });
    if (!D.code[U.prog].syntax[h.slice(7)]) choose("prog", progs.find((p) => D.code[p].syntax[h.slice(7)]));
  }
  if (h === "progress") view = "learn";
  if (!$("v-" + view)) view = "one";
  for (const s of document.querySelectorAll("main>section")) s.classList.toggle("on", s.id === "v-" + view);
  const tab = kind || view === "cards" ? "learn" : view === "pattern" ? "patterns" : view;
  for (const a of document.querySelectorAll("nav a, #more a")) a.hash === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  stop();
  if (view === "one") { drawOne(); scrollTo(0, 0); }
  if (view === "learn") { $("c-say").innerHTML = ""; drawLearn(); h === "progress" ? $(h).scrollIntoView({ block: "start" }) : scrollTo(0, 0); }
  if (view === "read") drawReader();
  if (view === "patterns") { B.at = ""; wires(); scrollTo(0, 0); if (move || basic) { $(h).open = true; $(h).scrollIntoView({ block: "start" }); } }
  if (view === "pattern") { drawPattern(); scrollTo(0, 0); }
  if (view === "syntax") { drawSyntax(); piece ? $(h).scrollIntoView({ block: "start" }) : scrollTo(0, 0); }
  if (view === "cards") { K.shown = ""; drawCards(); scrollTo(0, 0); }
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
  drawMoves();
  $("concepts").innerHTML = conceptList(D.path, true);
  seekable = null;
  if (!$("found").hidden) drawFound();
  drawHow();
  if ($("v-one").classList.contains("on")) drawOne();
  if ($("v-learn").classList.contains("on")) drawLearn();
  if ($("v-read").classList.contains("on")) drawReader();
  if ($("v-train").classList.contains("on")) drawTrainer();
  if ($("v-syntax").classList.contains("on")) drawSyntax();
  if ($("v-cards").classList.contains("on")) drawCards();
  if ($("v-pattern").classList.contains("on")) { const { run, f } = B; drawPattern(); Object.assign(B, { run, f }); $("player").innerHTML = ""; drawPlayer(); }
  curve();
}
$("lang").addEventListener("change", (e) => choose("lang", e.target.value));
$("art").addEventListener("change", (e) => choose("art", e.target.value));
document.addEventListener("change", (e) => { if (e.target.matches(".prog")) { if (W.stage) W.runner[U.prog].stop(); W.done = null; if (O.stage) O.runner[U.prog].stop(); O.done = null; choose("prog", e.target.value); } });
// Only the main set is inside the page. If the page was saved without its img/ folder, go back to that set.
document.addEventListener("error", (e) => { if (e.target.tagName === "IMG" && U.art !== D.sets[0]) choose("art", D.sets[0]); }, true);
refresh();
route();
}
