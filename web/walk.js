// The solution runs line by line and everything it keeps is drawn. The frames are made by code/python/trace.py.
// walker(box, walk, see) puts a player into box. walk = { code, marks, kinds, runs: [{ args, frames, got }] }.
// see = { line: called with the number of the line, need: what a tiny input is for,
//         moved: the reader went on, ask: runs the code and the inputs of the reader, draft: reads and keeps that code }
const isBox = (v) => v !== null && typeof v === "object" && !("num" in v) && !("node" in v) && !("tuple" in v);
const plain = (v) => v === null ? "None" : v === true ? "True" : v === false ? "False" : typeof v !== "object" ? String(v)
  : "num" in v ? v.num : "node" in v ? plain(v.val) : "tuple" in v ? `(${v.tuple.map(plain).join(", ")})` : "list" in v ? `[${v.list.map(plain).join(", ")}]`
  : "set" in v ? `{${v.set.map(plain).join(", ")}}` : "dict" in v ? `{${v.dict.map((p) => p.map(plain).join(": ")).join(", ")}}` : "…";
const placeOf = (v) => (v && v.tuple?.length === 2 && v.tuple.every(Number.isInteger) ? v.tuple : null);

// Every frame as a whole: what the names hold after its line, and which of them have just changed.
function stillsOf(frames) {
  let now = {};
  return frames.map(([line, changed, gone, asked, calls, gave]) => {
    const was = now;
    now = { ...now, ...changed };
    for (const name of gone) delete now[name];
    return { line, now, was, asked, calls, gave };
  });
}
const briefly = (text) => (U.tips ? text : text.split(":")[0]);            // what stands after the colon is a hint
const sayRole = (role) => briefly({ answers: txt("walk.answers"), dict: txt("walk.dict"), set: txt("walk.set"), queue: txt("walk.queue"), heap: txt("walk.heap"), stack: txt("walk.stack"), list: txt("walk.list"), grid: txt("walk.grid") }[role]);
function roleOf(name, v, marks) {
  if ("answers" in v) return "answers";
  for (const kind of ["dict", "set", "queue"]) if (kind in v) return kind;
  return marks.heap.includes(name) ? "heap" : marks.stack.includes(name) ? "stack" : "list";
}
// A grid is a list of equal rows, or a dictionary whose keys are the cells.
function gridOf(v, kind) {
  if (kind === "grid" && v.list?.length && v.list.every((r) => r.list?.length === v.list[0].list?.length)) return v.list.map((r) => r.list);
  const cells = v.dict?.map(([k, x]) => [placeOf(k), x]);
  if (!cells?.length || !cells.every(([at]) => at)) return null;
  const rows = [];
  for (const [[r, c], x] of cells) (rows[r] ??= [])[c] = x;
  return rows.length && rows.flat().length === cells.length && [...rows].every((r) => r?.length === rows[0].length) ? rows : null;
}
function drawTree(level, still) {
  const at = [], lines = [], rest = level.slice(1), nodes = level[0] === undefined || level[0] === null ? [] : [{ val: level[0], deep: 0 }];
  for (const node of nodes) for (const side of ["left", "right"]) {
    const val = rest.shift();
    if (val !== undefined && val !== null) nodes.push(node[side] = { val, deep: node.deep + 1 });
  }
  let x = 0;
  const place = (node) => { if (!node) return; place(node.left); node.x = x++; place(node.right); };
  place(nodes[0]);
  const waits = new Set(Object.values(still.now).flatMap((v) => v?.queue?.map((q) => q?.node) ?? []));
  const names = {};
  for (const [name, v] of Object.entries(still.now)) if (v?.node !== undefined) (names[v.node] ??= []).push(name);
  nodes.forEach((n, i) => {
    const X = n.x * 46 + 28, Y = n.deep * 62 + 22, on = names[i]?.some((name) => name !== "root");
    for (const kid of [n.left, n.right]) if (kid) lines.push(`<line x1="${X}" y1="${Y}" x2="${kid.x * 46 + 28}" y2="${kid.deep * 62 + 22}"/>`);
    at.push(`<rect class="n ${on ? "on" : waits.has(i) ? "done" : ""}" x="${X - 18}" y="${Y - 17}" width="36" height="34" rx="17"/><text x="${X}" y="${Y}">${esc(plain(n.val))}</text>`);
  });
  const w = Math.max(1, nodes.length) * 46 + 10, h = (Math.max(0, ...nodes.map((n) => n.deep)) + 1) * 62 - 18;
  return `<svg class="graph" viewBox="0 0 ${w} ${h}" style="max-width:${w * 1.15}px">${lines.join("")}${at.join("")}</svg>`;
}
function drawChain(still) {
  const rows = still.now["@nodes"], was = still.was["@nodes"] || [], names = {};
  for (const [name, v] of Object.entries(still.now)) if (v?.node !== undefined) (names[v.node] ??= []).push(name);
  const arrow = (i, to) => (to === null ? "∅" : to === i + 1 ? "→" : to === i - 1 ? "←" : `→ ${plain(rows[to][0])}`);
  return `<div class="chain">${rows.map(([val, to, any], i) => `<div class="${names[i] ? "on" : ""}"><b>${esc(plain(val))}</b><i class="${was[i] && was[i][1] !== to ? "new" : ""}">${esc(arrow(i, to))}</i>${any === undefined ? "" : `<small>${esc(txt("walk.random", { to: any === null ? "∅" : plain(rows[any][0]) }))}</small>`}<em>${esc((names[i] || []).join(", "))}</em></div>`).join("")}</div>`;
}
function drawBox(name, v, still, walk) {
  const { now, was } = still, { marks } = walk, role = roleOf(name, v, marks), old = was[name], box = (x, cls, under) => cell(plain(x), cls, under);
  const head = (what) => `<p class="small soft"><code>${esc(name)}</code> ${esc(what)}</p>`;
  const grid = gridOf(v, walk.kinds[name]);
  if (grid) {
    const pairs = (marks.cell[name] || []).map(([r, c]) => [now[r], now[c]]), here = [...pairs, ...Object.values(now).map(placeOf).filter(Boolean)];
    const waits = Object.values(now).flatMap((x) => x?.queue?.map(placeOf).filter(Boolean) ?? []), has = (list, r, c) => list.some((p) => p[0] === r && p[1] === c), before = old && gridOf(old, walk.kinds[name]);
    return head(sayRole("grid")) + `<div class="gridv small" style="grid-template-columns:repeat(${grid[0].length},minmax(0,1fr))">${grid.map((row, r) => row.map((x, c) => box(x, has(here, r, c) || (before && plain(before[r][c]) !== plain(x)) ? "hot" : has(waits, r, c) ? "was" : "")).join("")).join("")}</div>`;
  }
  if (role === "dict" || role === "answers") {
    const before = new Map((old?.[role] || []).map(([k, x]) => [plain(k), plain(x)]));
    return head(sayRole(role)) + `<div class="pairs">${v[role].map(([k, x]) => `<div class="${before.get(plain(k)) === plain(x) ? "" : "new"}"><b>${esc(plain(k))}</b><span>${esc(plain(x))}</span></div>`).join("") || `<span class="soft">${esc(txt("walk.empty"))}</span>`}</div>`;
  }
  const items = v[role] || v.list, before = (old?.[role] || old?.list || []).map(plain);
  if (role === "list") {
    const places = (marks.at[name] || []).filter((n) => Number.isInteger(now[n])), held = Object.keys(marks.holds).filter((n) => marks.holds[n] === name).flatMap((n) => now[n]?.list ?? now[n]?.queue ?? []);
    const span = marks.span.find((p) => p.every((n) => places.includes(n))), win = span && span.map((n) => now[n]);
    const cells = items.map((x, i) => box(x, [win && i >= win[0] && i <= win[1] && "win", held.includes(i) && "held", old && before.length && before[i] !== plain(x) && "hot"].filter(Boolean).join(" "), places.filter((n) => now[n] === i).join("\n")));
    return head(still.text ? txt("walk.string") : sayRole("list")) + `<div class="cells${items.some((x) => plain(x).length > 3) ? " wide" : ""}${places.length ? "" : " bare"}">${cells.join("") || `<span class="soft">${esc(txt("walk.empty"))}</span>`}</div>`;
  }
  // A place says little, so the value that stands there is shown next to it.
  const whole = now[marks.holds[name]], value = (x) => (whole && Number.isInteger(x) ? `${x}: ${plain(whole.list ? whole.list[x] ?? null : [...String(whole)][x] ?? null)}` : plain(x));
  const left = before.slice();
  const tags = items.map((x) => { const i = left.indexOf(plain(x)); if (i >= 0) left.splice(i, 1); return `<span class="${i < 0 ? "new" : ""}">${esc(value(x))}</span>`; });
  return head(sayRole(role)) + `<div class="held-in ${role}">${tags.join("") || `<i class="soft">${esc(txt("walk.empty"))}</i>`}</div>`;
}
// The run before its first line: only the input is there, and the code stands on its name.
function startOf(walk, run) {
  const lines = walk.code.split("\n"), at = lines.findIndex((line) => /^(?:def|class|function)\b/.test(line)), first = run.stills[0]?.now ?? {};
  const show = (v) => (Array.isArray(v) ? { list: v.map(show) } : v), now = {};
  Object.keys(walk.kinds).forEach((name, i) => { if (name in first) now[name] = first[name]?.node !== undefined || run.args[i] === undefined ? first[name] : show(run.args[i]); });
  if (first["@nodes"]) now["@nodes"] = first["@nodes"];
  return { line: Math.max(at, 0) + 1, now, was: now, asked: null, calls: [], gave: null, start: true };
}
const stillsIn = (walk, run) => { if (!run.stills) { run.stills = stillsOf(run.frames); run.stills.unshift(startOf(walk, run)); } return run.stills; };
// What the solution keeps, at the moment when it keeps the most.
function drawFull(walk, run) {
  const inside = (v) => Object.values(v)[0]?.length ?? 0, size = ({ now, calls }) => Object.keys(now).filter((n) => !n.startsWith("@") && !(n in walk.kinds) && isBox(now[n])).reduce((all, n) => all + inside(now[n]), calls.length > 1 ? calls.length : 0);
  const still = stillsIn(walk, run).reduce((best, x) => (size(x) > size(best) || (!size(best) && Object.keys(x.now).length > Object.keys(best.now).length) ? x : best));
  const given = run.args.map((v) => num(shortly(js(v)))).join(", ");
  return `<figure class="walk full"><figcaption class="small soft">${esc(txt("walk.full1"))} <code>${given}</code></figcaption>${drawStill({ ...still, was: still.now }, walk, run.args, true)}</figure>`;
}
function drawStill(still, walk, args, light) {
  const { now, was, calls } = still, names = Object.keys(now).filter((n) => !n.startsWith("@")), isArg = (n) => n in walk.kinds, tree = Object.keys(walk.kinds).find((n) => walk.kinds[n] === "tree");
  const boxes = names.filter((n) => isBox(now[n]) || (typeof now[n] === "string" && marksHave(walk.marks, n)));
  // The solution may have copied the grid into a shape of its own: then the copy is enough.
  const grids = boxes.filter((n) => gridOf(now[n], walk.kinds[n])), copied = grids.length > 1 ? grids.find(isArg) : "";
  if (copied) boxes.splice(boxes.indexOf(copied), 1);
  const shown = (n) => drawBox(n, typeof now[n] === "string" ? { list: [...now[n]] } : now[n], typeof now[n] === "string" ? { ...still, was: {}, text: true } : still, walk);
  const rest = names.filter((n) => !boxes.includes(n) && n !== tree && n !== copied && n !== "_" && !(now["@nodes"] && now[n]?.node !== undefined));
  // The input came from outside, so it is lit only when the code changes it.
  const isNew = (n) => (n in was ? plain(was[n]) !== plain(now[n]) : !isArg(n));
  const small = (list) => (list.length ? `<p class="vars">${list.map((n) => `<span class="${isNew(n) ? "new" : ""}"><code>${esc(n)}</code> ${esc(plain(now[n]))}</span>`).join("")}</p>` : "");
  const own = calls.length > 1 || (calls.length && walk.calls);
  const some = (of) => boxes.filter(of).map((n) => `<div class="hold">${shown(n)}</div>`).join("") + small(rest.filter(of));
  const part = (name, html) => `<section><h4>${esc(name)}</h4>${html || `<p class="soft">${esc(txt("walk.empty"))}</p>`}</section>`;
  const copy = copied ? `<p class="vars"><span><code>${esc(copied)}</code> ${esc(js(args[Object.keys(walk.kinds).indexOf(copied)]))}</span></p>` : "";
  const given = copy + (tree ? drawTree(args[Object.keys(walk.kinds).indexOf(tree)], still) : "") + (now["@nodes"] && !tree ? drawChain(still) : "") + some(isArg);
  const made = some((n) => !isArg(n))
    + (own ? `<div class="hold"><p class="small soft">${esc(briefly(txt("walk.calls")))}</p><div class="held-in calls">${calls.slice(walk.calls ? 0 : 1).map((c) => `<span>${esc(c)}</span>`).join("")}</div></div>` : "");
  return light ? `<section>${made}</section>` : (given ? part(txt("walk.given"), given) : "") + part(txt("walk.made"), made);
}
const marksHave = (marks, name) => name in marks.at || Object.values(marks.holds).includes(name);

// The line at work with its neighbors, or all the code.
function codeAt(lines, at, whole) {
  const real = lines.map((_, i) => i).filter((i) => lines[i].trim()), k = real.indexOf(at), from = Math.max(0, Math.min(k - 1, real.length - 3)), shown = whole ? lines.map((_, i) => i) : real.slice(from, from + 3);
  const left = Math.min(...shown.filter((i) => lines[i].trim()).map((i) => lines[i].search(/\S/)));
  return `<pre class="${whole ? "" : "near"}">${shown.map((i) => `<span class="ln${i === at ? " now" : ""}">${esc(lines[i].slice(left))}\n</span>`).join("")}</pre>`;
}
function walker(box, given, see) {
  // W.mine = the same inputs run by the code of the reader. Then that code is shown whole, with its own lines.
  const W = see.keep, walk = W.mine ? { ...given, ...W.mine, whole: true } : given, small = walk.climb ?? [], stop = () => { clearInterval(W.timer); W.timer = 0; };
  const all = [...small, ...walk.runs, ...(W.own ? [W.own] : [])], run = () => all[W.run] ?? all[small.length];
  const lines = walk.code.split("\n");
  stop();
  W.run ??= small.length;                                        // the whole example first, the tiny ones stand before it
  // One input is on the screen, the others wait in the list. The same input is not listed twice.
  const first = (i) => all.findIndex((r) => js(r.args) === js(all[i].args));
  const options = (from, to, name) => { const list = all.slice(from, to).map((r, i) => (first(from + i) < from + i ? "" : `<option value="${from + i}">${"ok" in r ? (r.ok ? "✓ " : "✗ ") : ""}${num(shortly(inside(r.args)))}</option>`)).join(""); return small.length && list ? `<optgroup label="${esc(name)}">${list}</optgroup>` : list; };
  box.innerHTML = `${all.length > 1 || see.ask ? `<select class="inputs" data-runs aria-label="${esc(txt("walk.input"))}">${options(0, small.length, txt("walk.small"))}${options(small.length, all.length, txt("walk.full"))}</select>` : ""}<p class="need small" hidden></p><div class="stage"></div><div class="step" aria-live="polite"></div>
    <div class="ctl"><button class="btn" data-go="start" aria-label="${esc(txt("player.start"))}">⏮︎</button><button class="btn" data-go="-1" aria-label="${esc(txt("player.back"))}">←</button><button class="btn main" data-go="play"></button><button class="btn" data-go="1" aria-label="${esc(txt("player.forward"))}">→</button><input type="range" min="0" aria-label="${esc(txt("player.step"))}"></div>
    ${see.ask ? `<details class="mine"${W.open ? " open" : ""}><summary>${esc(txt("walk.mine"))}</summary><form><label><span class="small soft">${esc(txt("walk.code"))}</span><textarea class="codebox" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label><label><span class="small soft">${esc(txt("walk.input"))}</span><input type="text" spellcheck="false" autocapitalize="off" autocomplete="off"></label><button class="btn main">${esc(txt("walk.go"))}</button><button class="btn flat" type="button" data-undo>${esc(txt("walk.undo"))}</button></form><p role="status">${esc(W.said || "")}</p></details>` : ""}`;
  const stage = box.querySelector(".stage"), step = box.querySelector(".step"), slider = box.querySelector("[type=range]"), need = box.querySelector(".need"), pick = box.querySelector("[data-runs]");
  const draw = () => {
    const now = run(), stills = stillsIn(walk, now), last = stills.length - 1, still = stills[W.f = Math.min(W.f, last)], at = all.indexOf(now);
    if (pick) pick.value = first(at);
    const says = U.tips && !W.mine && at < small.length ? see.need?.(at) : "";
    need.hidden = !says; need.innerHTML = says || "";
    stage.innerHTML = drawStill(still, walk, now.args);
    const verdict = !still.asked ? "" : still.asked[0] || !/^\s*for\b/.test(lines[still.line - 1]) ? `${still.asked[0] ? esc(still.asked[0]) + " → " : ""}<b>${esc(still.asked[1] ? txt("walk.yes") : txt("walk.no"))}</b>` : `<b>${esc(still.asked[1] ? txt("walk.next") : txt("walk.over"))}</b>`;
    const end = now.error ? `<b class="bad">${esc(now.error)}</b>` : `<b${now.ok === false ? ' class="bad"' : ""}>${esc(txt("player.answer", { got: "" }))}${num(js(now.got ?? null))}</b>${now.ok === false ? ` ${esc(txt("walk.want"))} ${num(js(now.want))}` : ""}`;
    step.innerHTML = `${codeAt(lines, still.line - 1, walk.whole || U.whole)}${walk.whole || see.below ? "" : `<button class="fold" data-whole>${esc(U.whole ? txt("walk.near") : txt("walk.whole"))}</button>`}<p>${still.start ? esc(txt("walk.start")) : ""}${still.gave && still.gave[1] !== null ? esc(txt("walk.gave", { name: still.gave[0], value: plain(still.gave[1]) })) + " " : ""}${verdict}${W.f === last ? ` ${end}` : ""}</p>`;
    const [head, back, main, next] = box.querySelectorAll("[data-go]");
    head.disabled = back.disabled = !W.f; next.disabled = W.f === last;
    main.textContent = W.timer ? txt("player.pause") : W.f === last ? txt("player.again") : txt("player.play");
    slider.max = last; slider.value = W.f;
    see.line?.(W.mine ? 0 : still.line);
  };
  const end = () => stillsIn(walk, run()).length - 1, go = (f) => { W.f = Math.max(0, Math.min(f, end())); draw(); };
  box.onclick = (e) => {
    const b = e.target.closest("[data-go]");
    if (e.target.closest("[data-whole]")) { store.set("whole", (U.whole = !U.whole) ? 1 : ""); draw(); return box.querySelector("[data-whole]").focus({ preventScroll: true }); }
    if (!b) return;
    see.moved?.();
    if (b.dataset.go === "start" || (b.dataset.go === "play" && W.f === end())) { stop(); return go(0); }      // back to the start, and wait there
    if (b.dataset.go !== "play") { stop(); return go(W.f + +b.dataset.go); }
    if (W.timer) { stop(); return draw(); }
    W.timer = setInterval(() => { if (!box.isConnected) return stop(); if (W.f >= end() - 1) stop(); go(W.f + 1); }, 900);
    draw();
  };
  if (pick) pick.onchange = () => { see.moved?.(); stop(); W.run = +pick.value; go(0); };
  slider.oninput = () => { see.moved?.(); stop(); go(+slider.value); };
  if (see.ask) editable(box, given, see, () => walker(box, given, see));
  draw();
}
// The form under the player: the code and the input of the reader. Changed code runs on every input of the problem, so it is clear where it breaks.
function editable(box, given, see, redraw) {
  const W = see.keep, form = box.querySelector("form"), area = form.querySelector("textarea"), field = form.querySelector("input"), undo = form.querySelector("[data-undo]");
  const say = (text) => { W.said = text; const p = box.querySelector("[role=status]"); if (p) p.textContent = text; };
  const same = (code) => code.trim() === given.code.trim(), fit = () => { area.style.height = "auto"; area.style.height = area.scrollHeight + 4 + "px"; undo.hidden = same(area.value) && !W.mine; };
  area.value = (W.code ??= see.draft() || given.code);
  field.value = W.text ?? inside(given.runs[0].args);
  area.oninput = () => { W.code = area.value; see.draft(same(area.value) ? "" : area.value); fit(); };
  area.onkeydown = (e) => typing(e, area, 4);
  field.oninput = () => { W.text = field.value; };
  box.querySelector("details").ontoggle = (e) => { W.open = e.target.open; fit(); };
  undo.onclick = () => { see.draft(""); Object.assign(W, { mine: null, own: null, code: given.code, run: undefined, f: 0, said: "" }); redraw(); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const small = given.climb ?? [], ready = [...small, ...given.runs], button = form.querySelector("button");
    let args;
    try { args = JSON.parse(`[${field.value}]`); } catch { return say(txt("walk.bad", { example: inside(given.runs[0].args) })); }
    const known = ready.findIndex((r) => js(r.args) === js(args)), mine = !same(area.value), code = mine ? area.value.trimEnd() : given.code;
    button.disabled = true;
    const done = await see.ask(code, [...(mine ? ready : []), ...(known < 0 ? [{ args }] : [])], say);
    button.disabled = false;
    if (done?.error) return say(done.error);
    if (!done) return;
    const own = known < 0 ? done.runs.pop() : null;
    if (own && !mine) delete own.ok;
    W.mine = mine ? { code, marks: done.marks, climb: done.runs.slice(0, small.length), runs: done.runs.slice(small.length) } : null;
    const list = mine ? [...done.runs, ...(own ? [own] : [])] : ready, bad = mine ? list.findIndex((r) => !r.ok) : -1, good = list.filter((r) => r.ok).length;
    Object.assign(W, { own, run: bad >= 0 ? bad : known < 0 ? ready.length : known, f: 0, said: !mine ? "" : bad < 0 ? txt("solve.all", { n: list.length }) : txt("solve.passed", { n: good, all: list.length }) });
    if (box.isConnected) { redraw(); box.scrollIntoView({ block: "start" }); }
  };
  fit();
}
const shortly = (text) => (text.length > 26 ? text.slice(0, 25) + "…" : text);
