{
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const num = (s) => esc(String(s).replace(/-(?=\d)/g, "−"));
const pct = (v) => (v == null ? "нет" : Math.round(v * 100) + "%");
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("algorhythm." + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("algorhythm." + k, JSON.stringify(v)); } catch {} },
};
const INK = { memory: "A", monotone: "B", traverse: "C", reuse: "D" };
const P = D.patterns, M = D.markers, V = D.votes, E = D.evidence;
const ANTI = Object.fromEntries(D.anti.map((a) => [a.id, a]));
const ink = (p) => INK[P[p].family];
const strongest = (key) => Object.entries(V.votes[key] || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || M[key].for[0];
const detect = makeDetector(D);
const lc = (n) => `https://leetcode.com/problems/${D.links[n]}/`;
const pic = (p) => `<div class="pic"><img src="${D.img[p]}" alt=""></div>`;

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
      ? `✕ ${P[ANTI[s.id].from].name}${ANTI[s.id].from === ANTI[s.id].to ? ": не так просто" : " → " + P[ANTI[s.id].to].name}`
      : `${P[best].name}${vote ? " +" + vote : ""}`;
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
  $("pair").textContent = pair ? `Похожая, но другая: ${pair}` : "";
  $("own").textContent = R.ownOn ? "Вернуться к задачам" : "Своё условие";
  $("own").setAttribute("aria-expanded", R.ownOn);
  $("ownbox").hidden = !R.ownOn;

  $("sheet").innerHTML = (prob ? `<span class="num"><a href="${lc(prob.lc)}">${prob.lc}. ${esc(prob.title)}</a>, пересказ</span>` : "")
    + (text.trim() ? paint(text, res, { sel: R.sel }) : `<span class="soft">Вставь текст выше, и маркеры проступят здесь.</span>`);

  const miss = prob && prob.main !== top;
  const fair = miss && prob.also.includes(top);
  $("verdict").innerHTML = pic(top)
    + `<h2>${silent ? "Маркеров нет" : esc(P[top].name)}</h2><p>${silent ? "Счёт держится на одной привычке. Это повод искать запреты и считать сложность." : esc(P[top].gist) + "."}</p>`
    + `<ul class="votes">` + res.order.slice(0, 5).map((p) =>
      `<li class="${ink(p)}"><button data-p="${p}" title="Открыть паттерн"><span class="nm">${esc(P[p].name)}</span><span class="dots">${dots(p, res)}</span><span class="sc">${res.score[p]}</span></button></li>`).join("") + `</ul>`
    + `<div class="key small soft"><span class="dots ${ink(top)}"><i class="habit"></i> фора частых</span><span class="dots ${ink(top)}"><i></i> голос маркера</span><span class="dots"><i class="add"></i> пришло по стрелке</span><span class="dots"><i class="minus"></i> снято</span></div>`
    + (prob ? `<div class="note">${miss ? `<p><b>${fair ? "Тоже подходит, но мы учим другой ответ" : "Здесь детектор ошибся"}: ${esc(P[prob.main].name)}.</b></p>` : ""}<p>${num(prob.note)}</p></div>` : "");

  const looks = { given: "Что дали", asked: "Что спросили", limits: "Что ограничили" };
  $("looks").innerHTML = Object.entries(looks).map(([look, title]) => {
    const keys = Object.keys(res.found).filter((k) => M[k].look === look);
    return `<div><h3>${title}</h3><div class="chips">${keys.map((k) => `<button class="chip ${ink(strongest(k))}${!R.sel?.cut && R.sel?.id === k ? " on" : ""}" data-id="${k}" data-cut="0">${esc(M[k].name)}</button>`).join("") || `<span class="soft">маркеров нет</span>`}</div></div>`;
  }).join("") + `<div><h3>Что отменили</h3><div class="chips">${Object.keys(res.fired).map((id) => `<button class="chip cut${R.sel?.cut && R.sel.id === id ? " on" : ""}" data-id="${id}" data-cut="1">${esc(ANTI[id].name)}</button>`).join("") || `<span class="soft">антимаркеров нет</span>`}</div></div>`;
  $("why").innerHTML = R.sel ? why(R.sel) : "";
}

const bar = (label, v, cls, inkCls = "") => `<div class="bar ${inkCls}"><span>${esc(label)}</span><i class="${cls}" style="width:${Math.max(1, (v || 0) * 100)}%"></i><b>${pct(v)}</b></div>`;

function why({ id, cut }) {
  if (cut) {
    const a = ANTI[id], e = E.anti[id], same = a.from === a.to;
    const demo = D.runs[a.from].findIndex((r) => r.anti === id);
    return `<div><p class="soft">Антимаркер «${esc(a.name)}»</p><p class="big">${esc(a.broken)}</p><p style="margin-top:12px">${esc(a.fix)}</p>
      <p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap">${demo > 0 ? `<a class="btn main" href="#p-${a.from}" data-run="${demo}">Посмотреть, как ломается</a>` : ""}<a class="btn" href="#p-${a.to}">${same ? "Открыть" : "Куда уходить:"} ${esc(P[a.to].name)}</a></p></div>
      <div>${e.n < 4 ? `<p>В корпусе таких задач ${e.n}, считать не на чем. Этот антимаркер держится на теории.</p>`
        : `<p class="soft">Похожие задачи без этой фразы и с ней (с ней ${e.n})</p><div class="bars">${bar(P[a.from].name + ", без", e.from[0], "base")}${bar(P[a.from].name + ", с ней", e.from[1], "blk")}${same ? "" : bar(P[a.to].name + ", без", e.to[0], "base", ink(a.to)) + bar(P[a.to].name + ", с ней", e.to[1], "", ink(a.to))}</div>`}</div>`;
  }
  const seen = V.seen[id], share = Object.entries(seen.share).sort((a, b) => b[1] - a[1]);
  return `<div><p class="soft">Маркер «${esc(M[id].name)}»</p><p class="big">${esc(M[id].why)}</p></div>
    <div>${share.length ? `<p class="soft">Доля паттерна среди ${seen.n} задач с этой фразой. Серым: среди всех</p><div class="bars">${share.map(([p, v]) => bar(P[p].name, v, "", ink(p)) + bar("среди всех", V.base[p], "base")).join("")}</div>`
      : `<p>В корпусе нет задач на проектирование структур, поэтому этот голос выставлен вручную.</p>`}</div>`;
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
const fams = Object.keys(D.families);
$("board").innerHTML = fams.map((f) => `<div class="fam ${INK[f]}"><h3>${esc(D.families[f].name)}</h3>${Object.keys(P).filter((p) => P[p].family === f)
  .map((p) => `<button class="tile" data-p="${p}">${pic(p)}<span>${esc(P[p].name)}</span></button>`).join("")}</div>`).join("")
  + `<svg class="wires" aria-hidden="true"><defs><marker id="tip1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1 9 5 1 9" style="fill:none;stroke:var(--ink);stroke-width:2"/></marker></defs><g></g></svg>`;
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
  const p = B.p, x = P[p], c = ink(p);
  const voters = Object.keys(M).filter((k) => V.votes[k]?.[p]).sort((a, b) => V.votes[b][p] - V.votes[a][p]);
  const out = D.anti.filter((a) => a.from === p), into = D.anti.filter((a) => a.to === p && a.from !== p);
  const move = (a) => { const e = E.anti[a.id]; return e.n < 4 ? `<span class="soft">в корпусе ${e.n} таких задач, держится на теории</span>` : `${esc(P[a.from].name)}: ${pct(e.from[0])} → ${pct(e.from[1])}` + (a.from === a.to ? "" : `<br>${esc(P[a.to].name)}: ${pct(e.to[0])} → <b>${pct(e.to[1])}</b>`); };
  $("detail").className = "wrap band " + c;
  $("detail").innerHTML = `<div class="detail">
    <div><h2 id="ptitle">${esc(x.name)}</h2><p style="margin-top:6px">${esc(x.gist)}.</p>
      <p class="inv"><span>${esc(x.invariant)}</span></p>
      <dl><div><dt>Проверь перед стартом</dt><dd>${esc(x.check)}</dd></div>
      <div><dt>Что меняется от задачи к задаче</dt><dd><ul>${x.knobs.map((k) => `<li>${esc(k)}</li>`).join("")}</ul></dd></div></dl></div>
    <div class="player ${c}" id="player"></div></div>
    <div class="two" style="margin-top:36px"><div><h3>Что за него голосует</h3><div class="rows" style="margin-top:12px">${voters.map((k) => `<div class="row"><div><span class="chip ${c}">${esc(M[k].name)} +${V.votes[k][p]}</span><p class="small" style="margin-top:6px">${esc(M[k].why)}</p></div><div class="bars">${V.seen[k].share[p] != null ? bar("с фразой", V.seen[k].share[p], "", c) + bar("среди всех", V.base[p], "base") : `<span class="small soft">голос выставлен вручную</span>`}</div></div>`).join("")}</div></div>
    <div><div class="codehead" style="margin-top:0"><h3>Скелет</h3><button class="btn flat" id="copy">Скопировать</button></div><pre id="code">${esc(x.code.trim())}</pre>
      <h3 style="margin-top:24px">Задачи</h3><div class="lcs">${x.lc.map((n) => `<a class="btn flat" href="${byLc[n] ? "#lc-" + n : lc(n)}" title="${esc(D.links[n])}">${n}</a>`).join("")}</div></div></div>
    <div style="margin-top:36px"><h3>${out.length ? "Когда он ломается и куда уходить" : "Своих антимаркеров пока нет"}</h3><div class="rows" style="margin-top:12px">${out.map((a) => `<div class="row"><div><span class="chip cut">${esc(a.name)}</span> ${a.from === a.to ? "" : `→ <a href="#p-${a.to}"><b>${esc(P[a.to].name)}</b></a>`}<p style="margin-top:8px">${esc(a.broken)} ${esc(a.fix)}</p></div><p class="small">${move(a)}</p></div>`).join("")}</div>
    ${into.length ? `<p style="margin-top:18px">Сюда приходят: ${into.map((a) => `<a href="#p-${a.from}">${esc(P[a.from].name)}</a> («${esc(a.name)}»)`).join(", ")}.</p>` : ""}</div>`;
  $("copy").addEventListener("click", (e) => navigator.clipboard.writeText(x.code.trim()).then(() => { e.target.textContent = "Скопировано"; }, () => { e.target.textContent = "Не вышло, выдели текст"; }));
  B.run = B.next;
  B.next = 0;
  B.f = 0;
  stop();
  drawPlayer();
  wires();
}

/* ---------- player ---------- */
const cell = (v, cls, under = "") => `<div class="cell ${cls}">${num(v)}${under ? `<em>${under}</em>` : ""}</div>`;
const VIEW = {
  row(run, f) {
    const cells = f.cells || run.cells, w = f.win || [1, 0];
    const at = (i) => Object.entries(f.ptr || {}).filter(([, v]) => v === i).map(([k]) => k).join("\n");
    return `<div class="cells${String(cells[0]).length > 3 ? " wide" : ""}">${cells.map((v, i) => cell(v, [i >= w[0] && i <= w[1] && "win", f.out?.includes(i) && "out", f.hot?.includes(i) && "hot"].filter(Boolean).join(" "), at(i))).join("")}</div>`;
  },
  lines(run, f) {
    const s = 100 / run.span, at = (a, b, cls, t) => `<div class="lane"><i class="${cls}" style="left:${a * s}%;width:${(b - a) * s}%">${t}</i></div>`;
    return `<div class="lanes">${run.lines.map(([a, b, c], i) => at(a, b, i === f.on ? "on" : "", c ? "цена " + c : `${a} – ${b}`)).join("")}<hr>${f.kept.map(([a, b]) => at(a, b, "kept", `${a} – ${b}`)).join("")}</div>`;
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
    const long = Object.keys(run.nodes).some((n) => n.length > 3);
    const rx = long ? 34 : 18;
    return `<svg class="graph" viewBox="0 0 320 226"><defs><marker id="tip2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1 9 5 1 9" style="fill:none;stroke:var(--soft);stroke-width:2"/></marker></defs>${run.edges.map(([a, b, w]) => {
      const [x1, y1] = xy(a), [x2, y2] = xy(b), d = Math.hypot(x2 - x1, y2 - y1), k = run.directed ? (Math.abs(x2 - x1) / d > 0.6 ? rx + 3 : 21) / d : 0;
      return `<line class="${onPath(a, b) ? "p" : ""}" x1="${x1}" y1="${y1}" x2="${x2 - (x2 - x1) * k}" y2="${y2 - (y2 - y1) * k}" ${run.directed ? 'marker-end="url(#tip2)"' : ""}/>${w ? `<text class="w" x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2}">${w}</text>` : ""}`;
    }).join("")}${Object.keys(run.nodes).map((n) => {
      const [x, y] = xy(n), cls = n === f.on ? "on" : f.done?.includes(n) ? "done" : f.wait?.includes(n) ? "wait" : "";
      return `<rect class="n ${cls}" x="${x - rx}" y="${y - 17}" width="${2 * rx}" height="34" rx="${long ? 8 : 17}"/><text x="${x}" y="${y}">${esc(n)}</text>`;
    }).join("")}</svg>`;
  },
};
function drawPlayer() {
  const runs = D.runs[B.p], run = runs[B.run], f = run.frames[B.f], last = B.f === run.frames.length - 1;
  const box = $("player");
  if (!box.firstChild) {
    box.innerHTML = `<div class="tabs" role="tablist">${runs.map((r, i) => `<button role="tab" data-r="${i}" class="${r.anti ? "bad" : ""}">${r.anti ? "Ломаем: " + esc(ANTI[r.anti].name) : "Работает"}</button>`).join("")}</div>
      <div class="stage"></div><p class="say" aria-live="polite"></p><div class="state"></div>
      <div class="ctl"><button class="btn" data-go="-1" aria-label="Шаг назад">←</button><button class="btn main" data-go="play"></button><button class="btn" data-go="1" aria-label="Шаг вперёд">→</button><input type="range" min="0" id="scrub" aria-label="Шаг"></div>`;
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
  box.querySelector(".stage").innerHTML = `<h3>${num(run.title)}</h3>${VIEW[run.view](run, f)}`
    + (f.mem ? `<div class="mem"><small>${num(f.mem[0])}</small>${f.mem[1].map((m) => `<span>${num(m)}</span>`).join("")}</div>` : "");
  box.querySelector(".say").innerHTML = num(f.say);
  const st = box.querySelector(".state");
  st.className = "state " + (f.ok ? "ok" : "no");
  st.innerHTML = `<span>${f.ok ? "Инвариант держится" : "Инвариант сломан"}${last ? (run.got === run.want ? `. Ответ: ${num(run.got)}` : `. Получили: ${num(run.got)}, верно: ${num(run.want)}`) : ""}</span>`;
  const [back, pl, fwd] = box.querySelectorAll("[data-go]");
  back.disabled = B.f === 0; fwd.disabled = last; pl.disabled = run.frames.length === 1;
  pl.textContent = B.timer ? "Пауза" : last ? "Сначала" : "Пуск";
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
    + (done ? `<div class="note"><p><b>${good ? "Верно" : fair ? "Тоже решает, но ближе другой" : "Мимо"}: ${esc(P[p.main].name)}.</b> ${num(p.note)}</p><p style="margin-top:8px"><a href="${lc(p.lc)}">${p.lc}. ${esc(p.title)}</a></p></div>
      <p style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn main" id="t-next">Следующая</button><a class="btn" href="#p-${p.main}">Разобрать паттерн</a></p>`
      : `<p style="margin-top:10px"><button class="btn" id="t-hint" ${T.hint ? "disabled" : ""}>${T.hint ? "Маркеры открыты" : "Подсветить маркеры"}</button></p>`);
  const mix = Object.entries(L.mix).sort((a, b) => b[1] - a[1])[0];
  $("t-right").innerHTML = `<div class="pick">${fams.map((f) => `<div class="${INK[f]}"><h3>${esc(D.families[f].name)}</h3>${Object.keys(P).filter((k) => P[k].family === f).map((k) => `<button class="opt ${done ? (k === p.main ? "right" : p.also.includes(k) ? "fair" : k === T.picked ? "wrong" : "") : ""}" data-k="${k}" ${done ? "disabled" : ""}>${esc(P[k].name)}</button>`).join("")}</div>`).join("")}</div>
    <div class="tally" style="margin-top:24px"><div><b>${L.right} / ${L.total}</b><span class="small soft">узнано</span></div><div><b>${L.streak}</b><span class="small soft">подряд</span></div><div><b>${L.best}</b><span class="small soft">лучшая серия</span></div></div>`
    + (mix && mix[1] > 1 ? `<p style="margin-top:14px">Чаще всего путаешь: ${mix[0].split(">").map((k) => esc(P[k].name)).join(" с ")}.</p>` : "");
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
$("pens").src = D.img.pens;
$("algo").textContent = D.algo;
$("figs").innerHTML = `<div><b>${pct(full[1])}</b>верный паттерн в первой тройке</div><div><b>${pct(full[0])}</b>верный паттерн на первом месте</div>`;
$("figsnote").textContent = `Проверено на ${E.unseen} задачах, которых не было при подсчёте голосов. Если всегда называть самые частые паттерны, выйдет ${pct(E.guess[1])} и ${pct(E.guess[0])}.`;
$("curvetitle").textContent = `Хватает ${enough} маркеров из ${Object.keys(M).length}`;
$("curvenote").textContent = `Добавляем маркеры по одному, каждый раз самый полезный. Первые десять: ${curveAll.slice(1, 11).map((c) => M[c.key].name[0].toLowerCase() + M[c.key].name.slice(1)).join("; ")}. Дальше точность почти не растёт.`;
$("curvetable").innerHTML = `<tr><th>Шаг</th><th align="left">Маркер</th><th>Первый</th><th>Тройка</th></tr>` + curveAll.map((c, i) => `<tr><td>${i}</td><td>${c.key ? esc(M[c.key].name) : "только привычка"}</td><td>${pct(c.hold[0])}</td><td>${pct(c.hold[1])}</td></tr>`).join("");
function curve() {
  const svg = $("curve"), w = svg.clientWidth, h = 340;
  if (!w) return;
  const n = curveAll.length - 1, l = 40, r = 16, t = 14, b = 44;
  const X = (i) => l + (i / n) * (w - l - r), Y = (v) => t + (1 - v) * (h - t - b);
  const line = (k) => curveAll.map((c, i) => `${i ? "L" : "M"}${X(i)} ${Y(c.hold[k])}`).join("");
  const pts = (k, c) => curveAll.map((q, i) => `<circle cx="${X(i)}" cy="${Y(q.hold[k])}" r="5" style="fill:${c};stroke:var(--ink);stroke-width:1.5"/>`).join("");
  svg.innerHTML = [0, .25, .5, .75, 1].map((v) => `<line class="g" x1="${l}" x2="${w - r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="dim" x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join("")
    + `<line x1="${X(enough)}" x2="${X(enough)}" y1="${Y(1)}" y2="${Y(0)}" style="stroke:var(--ink);stroke-dasharray:4 4"/><text x="${X(enough) - 8}" y="${Y(.93)}" text-anchor="end">дальше полный набор не лучше</text>`
    + `<path d="${line(1)}" style="fill:none;stroke:var(--ink);stroke-width:2"/><path d="${line(0)}" style="fill:none;stroke:var(--ink);stroke-width:2"/>${pts(1, "var(--memory)")}${pts(0, "var(--traverse)")}`
    + `<text class="lb" x="${X(2)}" y="${Y(curveAll[w < 600 ? 10 : 3].hold[1]) - 14}">в первой тройке</text><text class="lb" x="${X(2)}" y="${Y(curveAll[2].hold[0]) + 26}">на первом месте</text>`
    + [0, 5, 10, 15, 20].filter((i) => i <= n).map((i) => `<text class="dim" x="${X(i)}" y="${h - 22}" text-anchor="middle">${i}</text>`).join("")
    + `<text class="dim" x="${w - r}" y="${h - 4}" text-anchor="end">сколько маркеров</text>`
    + curveAll.map((c, i) => `<rect data-i="${i}" x="${X(i - .5)}" y="0" width="${(w - l - r) / n}" height="${h - b}" fill="transparent"/>`).join("");
}
const tip = $("tip");
$("curve").addEventListener("pointermove", (e) => {
  const i = e.target.dataset?.i;
  if (i == null) { tip.style.display = "none"; return; }
  const c = curveAll[i];
  tip.textContent = `${i}. ${c.key ? M[c.key].name : "Только привычка"}: тройка ${pct(c.hold[1])}, первое место ${pct(c.hold[0])}`;
  tip.style.cssText = `display:block;left:${Math.min(e.clientX + 14, innerWidth - 270)}px;top:${e.clientY - 60}px`;
});
$("curve").addEventListener("pointerleave", () => { tip.style.display = "none"; });

const firm = D.anti.filter((a) => a.from !== a.to && E.anti[a.id].n >= 8).sort((a, b) => (E.anti[b.id].to[1] - E.anti[b.id].to[0]) - (E.anti[a.id].to[1] - E.anti[a.id].to[0]));
const track = (p, [a, b]) => `<div class="${ink(p)}"><div class="small">${esc(P[p].name)} ${pct(a)} → <b>${pct(b)}</b></div><div class="track"><u style="left:${Math.min(a, b) * 100}%;width:${Math.abs(b - a) * 100}%"></u><i style="left:${a * 100}%"></i><i class="af" style="left:${b * 100}%"></i></div></div>`;
$("slopes").innerHTML = firm.map((a) => `<div class="slope"><div><span class="chip cut">${esc(a.name)}</span><span class="small soft"> ${E.anti[a.id].n} задач</span></div>${track(a.from, E.anti[a.id].from)}${track(a.to, E.anti[a.id].to)}</div>`).join("");
const keep = firm.filter((a) => E.anti[a.id].from[1] >= E.anti[a.id].from[0]);
$("slopenote").textContent = `Показаны антимаркеры, у которых нашлось хотя бы 8 задач. Ещё ${D.anti.length - firm.length} встречаются реже или не меняют паттерн, их числа есть в карточках паттернов.`
  + (keep.length ? ` ${keep.map((a) => `«${a.name}»`).join(" и ")}: здесь левый паттерн не просел, стрелка добавляет второй вариант, а не отменяет первый.` : "");

$("fams").innerHTML = fams.map((f) => `<div class="${INK[f]}"><div class="pic"><img src="${D.img[f]}" alt=""></div><h3>${esc(D.families[f].name)}</h3><p>${esc(D.families[f].idea)}</p><p class="soft">${esc(D.families[f].differ)}</p><pre>${esc(D.families[f].code.trim())}</pre></div>`).join("");

const sol = Object.values(D.branches).map((r) => ({ ...r, n: r.forks + r.whiles })).sort((a, b) => a.n - b.n || a.lc - b.lc);
const zero = sol.filter((r) => !r.n).length;
$("forktitle").textContent = `У ${zero} решений из ${sol.length} нет ни одной развилки`;
$("forktext").textContent = "Посчитано по синтаксическому дереву кода, вместе со вспомогательными функциями. Все 9 задач из исходной гипотезы подтвердились, добавились 139 и 1329. Общее у них одно: порядок шагов известен заранее, а значения меняют только состояние. Условие никуда не делось, оно спряталось внутрь max, get или any.";
$("strip").innerHTML = sol.map((r, i) => `${i === zero ? '<span class="gap"></span>' : ""}<a class="${r.n ? "" : "zero"}" href="${lc(r.lc)}" title="${esc(D.links[r.lc])}: развилок ${r.n}">${r.lc}</a>`).join("");

const ad = E.anti_rows.dev, au = E.anti_rows.unseen;
$("limits").innerHTML = [
  `Антимаркеры объясняют ошибки, но прирост точности пока не доказан. На обучающих задачах с ними первое место угадано ${ad.with[0]} раз из ${ad.n} вместо ${ad.without[0]}, на невиданных ${au.with[0]} из ${au.n} вместо ${au.without[0]}.`,
  `Контрольные задачи мы смотрели несколько раз по ходу работы, поэтому ${pct(full[0])} и ${pct(full[1])} могут быть немного завышены.`,
  "Правильным ответом считаем теги LeetCode. Их ставят люди, у задачи их обычно несколько, и попаданием считается любой.",
  "Тега для отрезков в корпусе нет, такие задачи размечены вручную. Задач на проектирование структур нет совсем.",
  "Задачи на странице даны в пересказе. Точность на них не измеряли, она посчитана только на настоящих условиях.",
  "Детектор читает только английские условия.",
].map((t) => `<li>${t}</li>`).join("");
$("foot").textContent = `В базе ${Object.keys(P).length} паттернов, ${Object.keys(M).length} маркеров, ${D.anti.length} антимаркера и ${D.problems.length} задачи. Голоса посчитаны на ${E.trained} задачах из открытого набора newfacade/LeetCodeDataset. Рисунки сделаны в ChatGPT и Gemini.`;

/* ---------- routing ---------- */
function route() {
  const h = location.hash.slice(1) || "read";
  let view = h;
  if (h.startsWith("p-") && P[h.slice(2)]) { view = "patterns"; B.p = h.slice(2); }
  if (h.startsWith("lc-") && byLc[h.slice(3)]) { view = "read"; R.lc = +h.slice(3); R.ownOn = false; R.sel = null; store.set("lc", R.lc); }
  if (!$("v-" + view)) view = "read";
  for (const s of document.querySelectorAll("main>section")) s.classList.toggle("on", s.id === "v-" + view);
  for (const a of document.querySelectorAll("nav a")) a.hash === "#" + view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  stop();
  if (view === "read") drawReader();
  if (view === "patterns") { drawPattern(); if (h.startsWith("p-")) $("detail").scrollIntoView({ block: "start" }); else scrollTo(0, 0); }
  if (view === "train") { T.lc ? drawTrainer() : nextTask(); scrollTo(0, 0); }
  if (view === "how") { curve(); scrollTo(0, 0); }
  if (view === "read" && h !== "read") scrollTo(0, 0);
}
addEventListener("hashchange", route);
addEventListener("resize", curve);
route();
}
