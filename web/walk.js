// The solution runs line by line and everything it keeps is drawn. The frames are made by code/python/trace.py.
// walker(box, walk, see) puts a player into box. walk = { code, marks, kinds, runs: [{ args, frames, got }] }.
// see = { first: the kept things go before the input, line: called with the number of the line, ask: runs an input of the reader }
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
const sayRole = (role) => ({ answers: txt("walk.answers"), dict: txt("walk.dict"), set: txt("walk.set"), queue: txt("walk.queue"), heap: txt("walk.heap"), stack: txt("walk.stack"), list: txt("walk.list"), grid: txt("walk.grid") })[role];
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
function drawStill(still, walk, args, first) {
  const { now, was, calls } = still, names = Object.keys(now).filter((n) => !n.startsWith("@")), isArg = (n) => n in walk.kinds, tree = Object.keys(walk.kinds).find((n) => walk.kinds[n] === "tree");
  const boxes = names.filter((n) => isBox(now[n]) || (typeof now[n] === "string" && marksHave(walk.marks, n)));
  // The solution may have copied the grid into a shape of its own: then the copy is enough.
  const grids = boxes.filter((n) => gridOf(now[n], walk.kinds[n])), copied = grids.length > 1 ? grids.find(isArg) : "";
  if (copied) boxes.splice(boxes.indexOf(copied), 1);
  boxes.sort((a, b) => (first ? isArg(a) - isArg(b) : isArg(b) - isArg(a)));
  const shown = (n) => drawBox(n, typeof now[n] === "string" ? { list: [...now[n]] } : now[n], typeof now[n] === "string" ? { ...still, was: {}, text: true } : still, walk);
  const rest = names.filter((n) => !boxes.includes(n) && n !== tree && n !== copied && n !== "_" && !(now["@nodes"] && now[n]?.node !== undefined));
  const own = calls.length > 1 || (calls.length && walk.calls);
  return (tree ? drawTree(args[Object.keys(walk.kinds).indexOf(tree)], still) : "") + (now["@nodes"] && !tree ? drawChain(still) : "")
    + boxes.map((n) => `<div class="hold">${shown(n)}</div>`).join("")
    + (own ? `<div class="hold"><p class="small soft">${esc(txt("walk.calls"))}</p><div class="held-in calls">${calls.slice(walk.calls ? 0 : 1).map((c) => `<span>${esc(c)}</span>`).join("")}</div></div>` : "")
    + (rest.length ? `<p class="vars">${rest.map((n) => `<span class="${plain(was[n] ?? null) !== plain(now[n]) || !(n in was) ? "new" : ""}"><code>${esc(n)}</code> ${esc(plain(now[n]))}</span>`).join("")}</p>` : "");
}
const marksHave = (marks, name) => name in marks.at || Object.values(marks.holds).includes(name);

function walker(box, walk, see) {
  const W = see.keep, stop = () => { clearInterval(W.timer); W.timer = 0; };
  const runs = () => (W.own ? [...walk.runs, W.own] : walk.runs), run = () => runs()[W.run] ?? walk.runs[0];
  const lines = walk.code.split("\n");
  stop();
  box.innerHTML = `<div class="tabs"${walk.runs.length > 1 || see.ask ? "" : " hidden"}></div>${walk.whole ? `<pre class="plain">${lines.map((line) => `<span class="ln">${esc(line)}\n</span>`).join("")}</pre>` : ""}<div class="stage"></div><div class="step" aria-live="polite"></div>
    <div class="ctl"><button class="btn" data-go="-1" aria-label="${esc(txt("player.back"))}">←</button><button class="btn main" data-go="play"></button><button class="btn" data-go="1" aria-label="${esc(txt("player.forward"))}">→</button><input type="range" min="0" aria-label="${esc(txt("player.step"))}"></div>
    ${see.ask ? `<details class="mine"${W.open ? " open" : ""}><summary>${esc(txt("walk.mine"))}</summary><form><input type="text" spellcheck="false" autocapitalize="off" aria-label="${esc(txt("walk.mine"))}"><button class="btn">${esc(txt("walk.go"))}</button></form><p class="small soft" role="status">${esc(W.said || "")}</p></details>` : ""}`;
  const tabs = box.querySelector(".tabs"), stage = box.querySelector(".stage"), step = box.querySelector(".step"), text = box.querySelectorAll(".ln"), slider = box.querySelector("[type=range]");
  const draw = () => {
    const now = run(), stills = (now.stills ??= stillsOf(now.frames)), last = stills.length - 1, still = stills[W.f = Math.min(W.f, last)];
    tabs.innerHTML = runs().map((r, i) => `<button data-run="${i}" aria-pressed="${r === now}">${num(shortly(inside(r.args)))}</button>`).join("");
    stage.innerHTML = drawStill(still, walk, now.args, see.first);
    const verdict = !still.asked ? "" : still.asked[0] || !/^\s*for\b/.test(lines[still.line - 1]) ? `${still.asked[0] ? esc(still.asked[0]) + " → " : ""}<b>${esc(still.asked[1] ? txt("walk.yes") : txt("walk.no"))}</b>` : `<b>${esc(still.asked[1] ? txt("walk.next") : txt("walk.over"))}</b>`;
    text.forEach((el, i) => el.classList.toggle("now", i === still.line - 1));
    step.innerHTML = `${walk.whole ? "" : `<pre>${esc(lines[still.line - 1].trim())}</pre>`}<p>${still.gave && still.gave[1] !== null ? esc(txt("walk.gave", { name: still.gave[0], value: plain(still.gave[1]) })) + " " : ""}${verdict}${W.f === last ? ` <b>${esc(txt("player.answer", { got: "" }))}${num(js(now.got))}</b>` : ""}</p>`;
    const [back, main, next] = box.querySelectorAll("[data-go]");
    back.disabled = !W.f; next.disabled = W.f === last;
    main.textContent = W.timer ? txt("player.pause") : W.f === last ? txt("player.again") : txt("player.play");
    slider.max = last; slider.value = W.f;
    see.line?.(still.line);
  };
  const go = (f) => { W.f = Math.max(0, Math.min(f, run().frames.length - 1)); draw(); };
  box.onclick = (e) => {
    const tab = e.target.closest("[data-run]"), b = e.target.closest("[data-go]");
    if (tab) { stop(); W.run = +tab.dataset.run; return go(0); }
    if (!b) return;
    if (b.dataset.go !== "play") { stop(); return go(W.f + +b.dataset.go); }
    if (W.timer) { stop(); return draw(); }
    if (W.f === run().frames.length - 1) W.f = 0;
    W.timer = setInterval(() => { if (!box.isConnected) return stop(); if (W.f >= run().frames.length - 2) stop(); go(W.f + 1); }, 900);
    draw();
  };
  slider.oninput = () => { stop(); go(+slider.value); };
  if (see.ask) {
    const form = box.querySelector("form"), field = form.querySelector("input"), say = (text) => { W.said = text; const p = box.querySelector("[role=status]"); if (p) p.textContent = text; };
    field.value = W.text ?? inside(walk.runs[0].args);
    field.oninput = () => { W.text = field.value; };
    box.querySelector("details").ontoggle = (e) => { W.open = e.target.open; };
    form.onsubmit = async (e) => {
      e.preventDefault();
      let args;
      try { args = JSON.parse(`[${field.value}]`); } catch { return say(txt("walk.bad", { example: inside(walk.runs[0].args) })); }
      const done = await see.ask(args, say);
      if (!done) return;
      if (!done.frames?.length) return say(done.error ?? "");
      Object.assign(W, { own: { args, frames: done.frames, got: done.got }, run: walk.runs.length, f: 0, said: "" });
      if (box.isConnected) { stop(); say(""); draw(); }
    };
  }
  draw();
}
const shortly = (text) => (text.length > 26 ? text.slice(0, 25) + "…" : text);
