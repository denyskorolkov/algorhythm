/* Memorizing. Everything that has an address can be put aside: a tab of a problem, one condition, a move, a concept, a piece of syntax, a pattern.
   The address is the name of the card. It comes back until it was recalled on KNOWN different days, then the gaps grow. */
const KNOWN = 3;
const cardsNow = () => store.get("cards", {});
const dropped = {};                                              // taken out by mistake and put back: what was known stays known
const knownCard = (row) => row.box + 1 >= KNOWN;

// The words of a card: what is asked and what is hidden. Null for an address that is not here any more.
function faceOf(id) {
  const [, kind, name] = id.match(/^([a-z]+|\d+)-(.+)$/) ?? [];
  if (kind === "p" && P[name]) return { name: pname(name), ask: txt("study.works"), front: `<img class="cardpic" src="${src(name)}" alt="">`, back: () => `<p><b>${esc(X.patterns[name].check)}</b></p>${stepsHow(name)}` };
  if (kind === "m" && D.moves[name]) return { name: X.moves[name].name, ask: txt("cards.explain"), front: "", back: () => `<p>${esc(X.moves[name].idea)}</p><p><b>${esc(txt("moves.when"))}</b> ${esc(X.moves[name].when)}</p><pre>${D.moves[name].slice(0, 3).map(([, line]) => esc(line)).join("\n")}</pre>` };
  if (kind === "concept" && D.concepts[name]) return { name: X.concepts[name].name, ask: txt("cards.explain"), front: "", back: () => `<p>${esc(X.concepts[name].idea)}</p>` };
  if (kind === "syntax") {
    const kit = D.code[progs.find((p) => p === U.prog && D.code[p].syntax[name]) ?? progs.find((p) => D.code[p].syntax[name])], piece = kit?.syntax[name];
    return piece ? { name: X.syntax.pieces[name].name, ask: txt("cards.prints"), front: `<pre>${esc(piece.code.trim())}</pre>`, back: () => `<pre class="gives">${esc(piece.gives.trim())}</pre><p>${esc(X.syntax.pieces[name].what)}</p>${partsOf(name, true)}` } : null;
  }
  const to = spotOf(id);
  if (!to) return null;
  const { lc: n, axis, knob } = to, c = asIf(n, () => subject()), e = c.e, front = `<p class="sheet">${esc(c.text)}</p>`, title = `${n}. ${byLc[n].title}`;
  if (knob) {
    const lines = () => asIf(n, () => codeOf(c.r)).filter(([line, , all]) => line && all.includes(knob)).map(([line]) => esc(line.trim()));
    return { name: title, ask: kname(e, knob), front, back: () => `<h2>${esc(kvalue(e, knob, c.r.knobs[knob], namesIn(n)))}</h2>${lines().length ? `<pre>${lines().join("\n")}</pre>` : ""}` };
  }
  if (axis === "code") return { name: title, ask: txt("cards.write"), front, back: () => `<pre>${shownCode(n).map(esc).join("\n")}</pre>` };
  if (axis === "swap") return { name: title, ask: AX().swap.ask, front: front + `<ul>${swapsOf(n).map((s) => `<li>${num(s.edits[0][0])} → <b>${num(s.edits[0][1])}</b></li>`).join("")}</ul>`,
    back: () => swapsOf(n).map((s) => `<p><b>${num(s.edits[0][1])}</b>: ${esc(bends(s) ? txt("one.turned") : txt("one.broken"))}. ${esc(X.swaps[s.id])}</p>`).join("") };
  return { name: title, ask: AX()[axis].ask, front, back: () => asIf(n, () => {
    if (axis === "cond" && c.r) return `<dl class="answers">${asksOf(n).map((k) => `<div><dt>${esc(kname(e, k))}</dt><dd><b>${esc(kvalue(e, k, c.r.knobs[k], namesIn(n)))}</b></dd></div>`).join("")}</dl>`;
    return `<h2>${esc(bigOf(c, axis))}</h2>${bodies[axis](c).reverse().join("")}`;
  }) };
}
const ready = () => Object.entries(cardsNow()).filter(([id, row]) => row.due <= today() && faceOf(id)).sort((a, b) => a[1].due - b[1].due).map(([id]) => id);

/* the two small buttons under everything that has an address */
const keepInner = (id) => { const row = cardsNow()[id]; return esc(!row ? txt("cards.add") : knownCard(row) ? txt("cards.known") : txt("cards.on")); };
const tools = (id) => `<p class="keeps"><button data-keep="${id}" aria-pressed="${id in cardsNow()}">${keepInner(id)}</button><button data-link="${id}">${esc(txt("cards.link"))}</button><a href="#cards" data-ready></a></p>`;
// A press changes only the buttons: the page does not move and nothing that is open gets closed.
function drawKept() {
  const cards = cardsNow(), n = ready().length;
  for (const b of document.querySelectorAll("[data-keep]")) { b.setAttribute("aria-pressed", b.dataset.keep in cards); b.innerHTML = keepInner(b.dataset.keep); }
  for (const a of document.querySelectorAll("[data-ready]")) { a.hidden = !n; a.textContent = n ? txt("cards.go", { n }) : ""; }
}
document.addEventListener("click", (e) => {
  const keep = e.target.closest("[data-keep]"), link = e.target.closest("[data-link]");
  if (keep) {
    const id = keep.dataset.keep, cards = cardsNow();
    if (cards[id]) { dropped[id] = cards[id]; delete cards[id]; } else cards[id] = dropped[id] ?? { box: -1, due: today() };
    store.set("cards", cards);
    drawKept();
  }
  if (link) navigator.clipboard.writeText(location.href.replace(/#.*/, "") + "#" + link.dataset.link).then(() => txt("cards.copied"), () => txt("cards.nolink")).then((said) => {
    link.textContent = said;
    setTimeout(() => { link.textContent = txt("cards.link"); }, 1600);
  });
});

/* the page: one question at a time, then the list of everything */
const K = { shown: "" };                                         // the card whose answer is open
function drawCards() {
  const cards = cardsNow(), all = Object.keys(cards).filter((id) => faceOf(id)), due = ready(), known = all.filter((id) => knownCard(cards[id])).length, id = due[0], face = id && faceOf(id), open = K.shown === id;
  const when = (row) => (row.due <= today() ? txt("learn.now") : inDays(row.due - today()));
  $("k-now").innerHTML = !all.length ? `<p>${esc(txt("cards.none"))}</p><p class="tools"><a class="btn main" href="#learn">${esc(txt("learn.title"))}</a></p>`
    : `${dashes(all.length, known, txt("cards.count", { n: known, all: all.length }))}<p class="small soft">${esc(txt("cards.count", { n: known, all: all.length }))}${due.length ? ` ${esc(txt("cards.left", { n: due.length }))}` : ""}</p>${!id ? `<p class="note">${esc(txt("cards.rest", { when: inDays(Math.min(...all.map((x) => cards[x].due)) - today()) }))}</p>`
    : `<article class="card"><p class="small soft">${esc(face.name)}</p><h2>${esc(face.ask)}</h2>${face.front}${open ? `<div class="back">${face.back()}<p class="small"><a href="#${id}">${esc(txt("cards.open"))}</a></p></div><p class="tools"><button class="btn" data-recall="no">${esc(txt("cards.no"))}</button><button class="btn main" data-recall="yes">${esc(txt("cards.yes"))}</button></p>` : `<p class="tools"><button class="btn main" data-show>${esc(txt("cards.show"))}</button></p>`}</article>`}`;
  $("k-all").hidden = !all.length;
  $("k-list").innerHTML = all.map((x) => { const f = faceOf(x); return `<li><a href="#${x}"><b>${esc(f.name)}</b><span class="small soft">${esc(f.ask)}</span></a><span class="small soft">${esc(knownCard(cards[x]) ? txt("cards.known") : when(cards[x]))}</span></li>`; }).join("");
}
$("k-now").addEventListener("click", (e) => {
  const b = e.target.closest("[data-recall]"), id = ready()[0];
  if (e.target.closest("[data-show]")) K.shown = id;
  else if (b) {
    const { [id]: row, ...rest } = cardsNow();
    store.set("cards", { ...rest, [id]: recall(row, b.dataset.recall === "yes", today()) });   // last in the row now, so the others come first
    K.shown = "";
  } else return;
  drawCards();
  $("k-now").querySelector(b ? "[data-show]" : "[data-recall=yes]")?.focus({ preventScroll: true });
  if (b) scrollTo(0, 0);
});
