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
function paint(text, res, { bare = false, sel = null } = {}) {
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
    out += esc(text.slice(at, s.a));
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
      + `>${esc(text.slice(s.a, s.b))}${first ? `<b>${esc(tag)}</b>` : ""}</mark>`;
    at = s.b;
  }
  return out + esc(text.slice(at));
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
    + (text.trim() ? paint(text, res, { sel: R.sel }) : `<span class="soft">${esc(txt("read.empty"))}</span>`);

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
  if (W.lc !== (prob?.lc ?? 0) || W.words !== U.lang + U.prog) drawSolve(prob);
}

const bar = (label, v, cls, inkCls = "") => `<div class="bar ${inkCls}"><span>${esc(label)}</span><i class="${cls}" style="width:${Math.max(1, (v || 0) * 100)}%"></i><b>${pct(v)}</b></div>`;

function why({ id, cut }) {
  if (cut) {
    const a = ANTI[id], e = E.anti[id], same = a.from === a.to, w = X.antimarkers[id];
    const from = pname(a.from), to = pname(a.to);
    const demo = D.runs[a.from].findIndex((r) => r.anti === id);
    return `<div><p class="soft">${esc(txt("why.anti", { name: w.name }))}</p><p class="big">${esc(w.broken)}</p><p style="margin-top:12px">${esc(w.fix)}</p>
      <p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">${demo > 0 ? `<a class="btn main" href="#p-${a.from}" data-run="${demo}">${esc(txt("why.demo"))}</a>` : ""}<a class="btn" href="#p-${a.to}">${esc(same ? txt("why.open", { name: to }) : txt("why.go", { name: to }))}</a></p></div>
      <div>${e.n < 4 ? `<p>${esc(txt("why.few", { n: e.n }))}</p>`
        : `<p class="soft">${esc(txt("why.compare", { n: e.n }))}</p><div class="bars">${bar(txt("why.without", { name: from }), e.from[0], "base")}${bar(txt("why.with", { name: from }), e.from[1], "blk")}${same ? "" : bar(txt("why.without", { name: to }), e.to[0], "base", ink(a.to)) + bar(txt("why.with", { name: to }), e.to[1], "", ink(a.to))}</div>`}</div>`;
  }
  const seen = V.seen[id], share = Object.entries(seen.share).sort((a, b) => b[1] - a[1]);
  return `<div><p class="soft">${esc(txt("why.marker", { name: mname(id) }))}</p><p class="big">${esc(X.markers[id].why)}</p></div>
    <div>${share.length ? `<p class="soft">${esc(txt("why.share", { n: seen.n }))}</p><div class="bars">${share.map(([p, v]) => bar(pname(p), v, "", ink(p)) + bar(txt("why.all"), V.base[p], "base")).join("")}</div>`
      : `<p>${esc(txt("why.byhand"))}</p>`}</div>`;
}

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
      <div><dt>${esc(txt("patterns.knobs"))}</dt><dd><ul>${x.knobs.map((k) => `<li>${esc(k)}</li>`).join("")}</ul></dd></div></dl></div>
    <div class="player ${c}" id="player"></div></div>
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
  $("fams").innerHTML = fams.map((f) => `<div class="${INK[f]}">${pic(f)}<h3>${esc(X.families[f].name)}</h3><p>${esc(X.families[f].idea)}</p><p class="soft">${esc(X.families[f].differ)}</p><pre>${esc(code(f))}</pre></div>`).join("");
  $("fold").textContent = code("fold");
  $("forktitle").textContent = txt("fork.title", { n: zero, all: sol.length });
  $("strip").innerHTML = sol.map((r, i) => `${i === zero ? '<span class="gap"></span>' : ""}<a class="${r.n ? "" : "zero"}" href="${lc(r.lc)}" title="${esc(txt("fork.count", { name: D.links[r.lc], count: r.n }))}">${r.lc}</a>`).join("");
  const ad = E.anti_rows.dev, au = E.anti_rows.unseen;
  $("limits").innerHTML = [
    txt("limits.anti", { n: ad.with[0], all: ad.n, before: ad.without[0], unseen: au.with[0], unseenall: au.n, unseenbefore: au.without[0] }),
    txt("limits.peeked", { first: pct(full[0]), three: pct(full[1]) }),
    txt("limits.tags"), txt("limits.bylabel"), txt("limits.retold"), txt("limits.english"),
  ].map((s) => `<li>${esc(s)}</li>`).join("");
  $("foot").textContent = txt("foot.base", {
    patterns: txt("foot.patterns", { n: Object.keys(P).length }), markers: txt("foot.markers", { n: all }),
    anti: txt("foot.anti", { n: D.anti.length }), problems: txt("foot.problems", { n: D.problems.length }), trained: E.trained,
  }) + " " + X.sets[U.art].credit;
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
const W = { lc: 0, showing: false, stage: "", done: null, runner: {} };
// kb/tests.toml says two_sum and int[], the code language says how it writes them: twoSum and number[].
const camel = (name) => name.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const spell = (name) => (D.code[U.prog].names === "camel" ? camel(name) : name);
function stub(lc) {
  const s = D.tests[lc], { stub: kit, types = {} } = D.code[U.prog];
  const type = (kind = "nothing") => kind.replace(/^\w+/, (w) => types[w] ?? w);
  const write = (form, name, list, gives) => {
    const args = list.map((a) => { const [arg, kind] = a.split(": "); return fill(kit.arg, { name: spell(arg), type: type(kind) }); });
    return fill(form, { name: spell(name), args, more: args.map((a) => ", " + a).join(""), gives: type(gives) });
  };
  if (!s.class) return write(kit.function, s.name, s.args, s.gives === "first" ? undefined : s.gives);
  return write(kit.class, s.class, s.args) + s.methods.map((m) => {
    const [, name, args, gives] = m.match(/(\w+)\((.*)\)(?: -> (.+))?/);
    return write(kit.method, name, args ? args.split(", ") : [], gives);
  }).join("") + (kit.end ?? "");
}
// The tests of a class call its methods by name. A reader's own tests may have been saved in another code language.
const spellCalls = (text, { methods = [] }) => methods.map((m) => m.split("(")[0]).reduce((t, name) =>
  t.replaceAll(`"${camel(name)}"`, `"${name}"`).replaceAll(`"${name}"`, `"${spell(name)}"`), text);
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
function drawSolve(prob) {
  const box = $("solve"), kit = D.code[U.prog], answer = prob && kit.solutions[prob.lc];
  W.words = U.lang + U.prog;
  if (W.lc !== (prob?.lc ?? 0)) {
    if (W.stage) W.runner[U.prog].stop();
    Object.assign(W, { lc: prob?.lc ?? 0, showing: false, done: null });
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
  const ready = spellCalls(tests.cases.trim(), tests);
  own.value = spellCalls(store.get("tests." + prob.lc, ""), tests) || ready;
  const fit = (el) => { el.style.height = "auto"; el.style.height = el.scrollHeight + 4 + "px"; };
  const load = () => {
    editor.value = W.showing ? answer.trim() + "\n" : store.get(draftKey(), "") || stub(prob.lc);
    editor.readOnly = W.showing;
    $("s-show").textContent = W.showing ? txt("solve.hide") : txt("solve.show");
    $("s-reset").hidden = W.showing;
    fit(editor); fit(own);
  };
  load();
  editor.addEventListener("input", () => { store.set(draftKey(), editor.value); fit(editor); });
  editor.addEventListener("keydown", (e) => typing(e, editor, kit.indent));
  own.addEventListener("input", () => { store.set("tests." + prob.lc, own.value); fit(own); });
  $("s-show").addEventListener("click", () => { W.showing = !W.showing; W.done = null; load(); drawResult(); });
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
  const js = (v) => (Array.isArray(v) ? `[${v.map(js).join(", ")}]` : JSON.stringify(v));
  $("s-rows").innerHTML = (done?.rows || []).map((r) => `<div class="result ${r.ok ? "ok" : "no"}"><b aria-label="${esc(r.ok ? txt("solve.good") : txt("solve.bad"))}">${r.ok ? "✓" : "✕"}</b><dl>${line(txt("solve.input"), js(r.args).slice(1, -1))}${
    "want" in r ? line(txt("solve.want"), js(r.want)) : ""}${"got" in r && !r.ok ? line(txt("solve.got"), js(r.got)) : ""}${
    r.error ? line(txt("solve.error"), r.error) : ""}${r.printed ? line(txt("solve.printed"), r.printed) : ""}</dl></div>`).join("");
}

/* ---------- routing ---------- */
function route() {
  const h = location.hash.slice(1) || "read";
  let view = h;
  if (h.startsWith("p-") && P[h.slice(2)]) { view = "patterns"; B.p = h.slice(2); }
  const solve = h.startsWith("solve-"), n = h.slice(h.indexOf("-") + 1);
  if ((solve || h.startsWith("lc-")) && byLc[n]) { view = "read"; R.lc = +n; R.ownOn = false; R.sel = null; store.set("lc", R.lc); }
  if (!$("v-" + view)) view = "read";
  for (const s of document.querySelectorAll("main>section")) s.classList.toggle("on", s.id === "v-" + view);
  for (const a of document.querySelectorAll("nav a")) a.hash === "#" + view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  stop();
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
