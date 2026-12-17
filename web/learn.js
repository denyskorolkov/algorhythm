/* Learning goes through the problems in one order, and through the same steps in each. A step has things to know: some are the same in many problems
   (a piece of syntax, how a pattern works, the frame of the code), one is its own. The reader says "I know it" once, and it steps aside everywhere.
   The check asks what is known. What was forgotten goes back to its step. Every thing is kept by its address. */
const STEPS = D.axes.steps;
const ownOf = (p) => D.path.filter((n) => byLc[n].main === p);
const MAIN = Object.fromEntries(D.path.map((n) => [n, byLc[n].main]));
const today = () => dayOf(new Date());

let mind = null;                                                 // what is known, read once
const knownNow = () => (mind ??= store.get("known", null) ?? fromOld());
function keepKnown(next, visit = true) {
  store.set("known", mind = next);
  if (visit) store.set("seen", today());
}
addEventListener("storage", (e) => { if (e.key === "algorhythm.known") mind = null; });      // another tab of this page
// The records of the earlier versions: a list of problems, then a plan and a place in it, then cards.
function fromOld() {
  const plan = { ...store.get("plan", Object.fromEntries(store.get("learned", []).map((n) => [n, { box: 0, due: today() }]))) };
  for (const { lc, axis } of Object.values(store.get("place", null) ?? {})) if (byLc[lc] && !plan[lc]) plan[lc] = { box: -1, due: today(), steps: walkSteps(lc).slice(0, Math.max(0, walkSteps(lc).indexOf(axis))).filter((step) => step !== "syntax") };
  for (const n in plan) if (!byLc[n]) delete plan[n];
  const known = fromPlan(plan, store.get("cards", {}), walkSteps, itemsOf);
  if (Object.keys(known).length) store.set("known", known);
  return known;
}

/* what there is to know in a problem */
const seenPieces = {};
const piecesOf = (n) => (seenPieces[U.prog + n] ??= Object.entries(D.code[U.prog].syntax).filter(([, { re }]) => shownCode(n).some((line) => new RegExp(re).test(line))).map(([id]) => id));
const walkSteps = (n) => STEPS.filter((step) => (step !== "loops" || A.facts[n].loops) && (step !== "syntax" || piecesOf(n).length));
const sharedOf = (n, step) => ({
  syntax: () => piecesOf(n).map((id) => "syntax-" + id),
  pattern: () => ["how-pattern", "p-" + MAIN[n], ...conceptsOf([n]).map((id) => "concept-" + id)],
  struct: () => ["how-struct", ...A.facts[n].struct.map((kind) => "struct-" + kind)],
  code: () => (D.recipes[n] ? ["frame-" + D.recipes[n].engine] : []),
}[step] ?? (() => ["how-" + step]))();
const itemsOf = (n, step) => [...sharedOf(n, step), ...(step === "syntax" ? [] : [`${n}-${step}`])];
const openIn = (n, step) => itemsOf(n, step).filter((id) => !knows(knownNow()[id]));
const doneIn = (n) => walkSteps(n).filter((step) => !openIn(n, step).length);
const openStep = (n) => walkSteps(n).find((step) => openIn(n, step).length);
const lostIn = (n) => walkSteps(n).filter((step) => itemsOf(n, step).some((id) => knownNow()[id]?.box < 0));
// A problem is passed when its own steps are known. What it shares with others can come back without taking it away.
const passed = (n) => walkSteps(n).every((step) => step === "syntax" || knows(knownNow()[`${n}-${step}`]));
const listFor = (p) => (P[p] ? ownOf(p) : D.path);
const firstOpen = (list) => list.find(openStep);
const homeOf = (id) => { for (const n of D.path) for (const step of walkSteps(n)) if (itemsOf(n, step).includes(id)) return addressOf(n, step); return ""; };

const before = {};                                               // taken back by mistake and said again: the gap stays as it was
function mark(ids, on) {
  const next = { ...knownNow() };
  for (const id of ids) {
    if (on) { if (!knows(next[id])) next[id] = before[id] ?? recall(undefined, true, today()); delete before[id]; }
    else { if (knows(next[id])) before[id] = next[id]; next[id] = recall(next[id], false, today()); }
  }
  keepKnown(next);
}

/* the two small buttons under everything that has an address */
const keepInner = (id) => esc(knows(knownNow()[id]) ? txt("know.yes") : txt("know.mark"));
const keepButton = (id) => `<button data-keep="${id}" aria-pressed="${knows(knownNow()[id])}">${keepInner(id)}</button>`;
const tools = (id, keep = true) => `<p class="keeps">${keep ? keepButton(id) : ""}<button data-link="${id}">${esc(txt("know.link"))}</button></p>`;
function drawKept() {
  for (const b of document.querySelectorAll("[data-keep]")) {
    const on = knows(knownNow()[b.dataset.keep]);
    b.setAttribute("aria-pressed", on); b.innerHTML = keepInner(b.dataset.keep);
    b.closest(".pieces article")?.classList.toggle("known", on);
  }
  if ($("y-known")) $("y-known").innerHTML = syntaxCount();
}
document.addEventListener("click", (e) => {
  const keep = e.target.closest("[data-keep]"), link = e.target.closest("[data-link]");
  if (keep) {
    const id = keep.dataset.keep, home = keep.closest("#o-axis, #o-key");
    mark([id], keep.getAttribute("aria-pressed") !== "true");
    if (!home) return drawKept();
    const all = () => [...home.querySelectorAll(".share [data-keep]")], at = all().indexOf(keep);
    O.kept = !!keep.closest(".knowns");
    drawOne();                                                   // the block steps aside, the next one takes its place
    (all()[Math.min(Math.max(at, 0), all().length - 1)] ?? $("o-next").querySelector("button"))?.focus({ preventScroll: true });
  }
  if (link) navigator.clipboard.writeText(location.href.replace(/#.*/, "") + "#" + link.dataset.link).then(() => txt("know.copied"), () => txt("know.nolink")).then((said) => {
    link.textContent = said;
    setTimeout(() => { link.textContent = txt("know.link"); }, 1600);
  });
});

/* what many problems share, on the page of one of them */
function shareBlock(id, n) {
  const cut = id.indexOf("-"), kind = id.slice(0, cut), name = id.slice(cut + 1), button = `<p class="keeps">${keepButton(id)}</p>`;
  if (kind === "concept") return conceptBox(name, [n]);
  if (kind === "syntax") {
    const { code, gives, re } = D.code[U.prog].syntax[name], line = shownCode(n).find((x) => new RegExp(re).test(x));
    return `<article class="share"><h3>${esc(X.syntax.pieces[name].name)}</h3><code class="seen">${esc(line.trim())}</code><p>${esc(X.syntax.pieces[name].what)}</p><details><summary>${esc(txt("syntax.example"))}</summary><pre>${esc(code.trim())}</pre><p class="small soft">${esc(txt("syntax.prints"))}</p><pre class="gives">${esc(gives.trim())}</pre>${partsOf(name, true)}</details>${button}</article>`;
  }
  const [title, body] = kind === "p" ? [`${pname(name)}: ${txt("study.works")}`, stepsHow(name)] : kind === "struct" ? [AX().structs[name].name, `<p>${esc(AX().structs[name].when)}</p>`] : [txt("look.how"), `<p>${esc(AX()[name].how)}</p>`];
  return `<article class="share"><h3>${esc(title)}</h3>${body}${button}</article>`;
}
// [what is still to learn, what is known and put away in one line]
function sharesOf(n, step) {
  const all = sharedOf(n, step).filter((id) => !id.startsWith("frame-")), fresh = all.filter((id) => !knows(knownNow()[id])), kept = all.filter((id) => !fresh.includes(id));
  const draw = (list) => list.map((id) => shareBlock(id, n)).join("");
  return [fresh.length ? `<div class="shares">${draw(fresh)}</div>` : "", kept.length ? `<details class="knowns" data-kept${O.kept ? " open" : ""}><summary>✓ ${esc(txt("know.already", { n: kept.length }))}</summary><div class="shares">${O.kept ? draw(kept) : ""}</div></details>` : ""];
}
// The frame of the code: grey lines that every problem of the family has. Once it is known, they fold.
const frameKnown = (r) => knows(knownNow()["frame-" + r.engine]);
function frameBlock(r) {
  const id = "frame-" + r.engine, n = Object.values(D.recipes).filter((x) => x.engine === r.engine).length, name = txt("know.frame", { name: pname(r.engine) });
  return frameKnown(r) ? `<p class="keeps"><button data-unfold>${esc(O.frame ? txt("know.fold") : txt("know.unfold"))}</button>${O.frame ? keepButton(id) : ""}</p>`
    : `<article class="share"><h3>${esc(name)}</h3><p>${esc(txt("know.framenote", { n }))}</p><p class="keeps">${keepButton(id)}</p></article>`;
}
$("o-key").addEventListener("click", (e) => { if (e.target.closest("[data-unfold]")) { O.frame = !O.frame; drawOne(); $("o-key").querySelector("[data-unfold]").focus({ preventScroll: true }); } });

/* from step to step */
const listNow = () => listFor(O.from);
const stepAfter = (n, step) => { const steps = walkSteps(n); return steps.slice(steps.indexOf(step) + 1).find((x) => openIn(n, x).length); };
// The next problem with something to learn. After the last one it starts from the beginning, where something was left.
function problemAfter(n) { const list = listNow(), at = list.indexOf(n); return firstOpen([...list.slice(at + 1), ...list.slice(0, Math.max(at, 0))]); }
function nextButtons(c) {
  if (c.own || O.swap || !walkSteps(c.n).includes(O.axis)) return "";
  const open = openIn(c.n, O.axis), to = stepAfter(c.n, O.axis), next = to ? AX()[to].name : byLc[problemAfter(c.n)]?.title ?? txt("learn.finish"), left = to ? [] : walkSteps(c.n).filter((x) => x !== O.axis && openIn(c.n, x).length);
  return `<p class="tools">${open.length ? `<button class="btn main" data-on="know">${esc(txt("learn.know"))}</button><button class="btn flat" data-on="skip">${esc(txt("learn.skip"))}</button>` : `<button class="btn main" data-on="skip">${esc(txt("learn.further"))}</button>`}</p>
    <p class="small soft">${esc(txt("learn.then", { name: next }))}${left.length ? ` ${esc(txt("learn.left", { list: left.map((x) => AX()[x].name) }))}` : ""}</p>`;
}
$("o-next").addEventListener("click", (e) => {
  const b = e.target.closest("[data-on]");
  if (!b) return;
  const n = O.lc, to = stepAfter(n, O.axis);
  if (b.dataset.on === "know") mark(openIn(n, O.axis), true);
  const next = to ? n : problemAfter(n);
  if (!next) { location.hash = "learn"; return; }
  location.hash = addressOf(next, to ?? openStep(next));
});
const inDays = (n) => (n < 1 ? txt("learn.now") : n === 1 ? txt("learn.tomorrow") : txt("learn.days", { n }));
const dashes = (all, at, label) => `<div class="steps" role="img" aria-label="${esc(label)}">${Array.from({ length: all }, (_, k) => `<i class="${k < at ? "past" : k === at ? "now" : ""}"></i>`).join("")}</div>`;
const fillBar = (n, all) => `<span class="fill" role="img" aria-label="${esc(txt("know.count", { n, all }))}"><i style="width:${all ? (100 * n) / all : 0}%"></i></span>`;
// How much of a pattern is known: how it works, and the own steps of its problems.
function progressOf(p) {
  const ids = ["p-" + p, ...ownOf(p).flatMap((n) => walkSteps(n).filter((step) => step !== "syntax").map((step) => `${n}-${step}`))];
  return [ids.filter((id) => knows(knownNow()[id])).length, ids.length];
}

/* the page of learning */
let wholePath = false;
function drawLearn() {
  $("learnpic").src = src("learn");
  const known = knownNow(), met = D.path.filter(passed), place = firstOpen(D.path), at = D.path.indexOf(place), due = dueNow(known, today()).filter(exists).length, away = longAway(known, store.get("seen", 0), today()), level = LEVELS(), any = oldest(known).length;
  const go = (main) => (place ? `<a class="btn${main ? " main" : ""}" href="#${addressOf(place, openStep(place))}">${esc(any ? txt("learn.on") : txt("learn.start"))}</a>` : "");
  const stop = place ? `<p class="stop"><span class="small soft">${esc(txt("learn.at", { n: at + 1, all: D.path.length, name: AX()[openStep(place)].name }))}</span><b>${place}. ${esc(byLc[place].title)}</b></p>` : `<p class="stop"><b>${esc(txt("learn.all"))}</b></p>`;
  // First what is known is asked, so that learning starts from what was forgotten.
  $("today").innerHTML = due ? `<p class="stop"><span class="small soft">${esc(away ? txt("check.away", { n: today() - store.get("seen", 0) }) : txt("check.first"))}</span><b>${esc(away ? txt("check.exam") : txt("check.due", { n: due }))}</b></p><p class="tools"><a class="btn main" href="#check">${esc(away ? txt("check.startexam") : txt("check.start"))}</a></p>${stop}<p class="tools">${go(false)}</p>`
    : `${stop}<p class="tools">${go(true)}${any ? `<a class="btn" href="#check">${esc(txt("check.title"))}</a>` : ""}</p>`;
  drawCopy();
  const from = Math.min(Math.max(0, at - 2), D.path.length - 8), rows = wholePath || !place ? D.path : D.path.slice(from, from + 8);
  const state = (n) => { const lost = lostIn(n), done = doneIn(n).length, all = walkSteps(n).length; return lost.length ? ". " + txt("learn.lost", { list: lost.map((x) => AX()[x].name) }) : passed(n) && done === all ? ", " + txt("learn.passed") : done ? ". " + txt("learn.steps", { n: done, all }) : ", " + level[byLc[n].level]; };
  $("path").innerHTML = `<p class="small soft">${esc(txt("learn.met", { n: met.length, all: D.path.length }))}</p><div class="steps whole" aria-hidden="true">${D.path.map((n) => `<i class="${n === place ? "now " : ""}${passed(n) ? "past" : lostIn(n).length ? "lost" : ""}"></i>`).join("")}</div><ol class="path">${rows.map((n) => { const ok = passed(n) && !openStep(n); return `<li value="${D.path.indexOf(n) + 1}" class="${ink(MAIN[n])}${n === place ? " here" : ok ? " past" : ""}"${n === place ? ' aria-current="step"' : ""}><span class="nth">${ok ? `<span role="img" aria-label="${esc(txt("learn.passed"))}">✓</span>` : D.path.indexOf(n) + 1}</span><img src="${src(MAIN[n])}" alt=""><span><a href="#${n}">${esc(byLc[n].title)}</a><span class="small soft">LeetCode ${n}, ${esc(pname(MAIN[n]))}${esc(state(n))}</span></span></li>`; }).join("")}</ol>
    <p class="tools"><button class="btn flat" data-path>${esc(wholePath ? txt("learn.less") : txt("learn.more", { n: D.path.length }))}</button><button class="btn flat" data-mine>${esc(txt("look.own"))}</button>${emptyCopy(progressNow()) ? "" : `<button class="btn flat" data-reset="ask">${esc(txt("reset.ask"))}</button>`}</p><div id="l-reset" role="status"></div>`;
}
let beforeReset = null;                                          // until the page is closed everything can be put back
$("path").addEventListener("click", (e) => {
  if (e.target.closest("[data-path]")) { wholePath = !wholePath; return drawLearn(); }
  if (e.target.closest("[data-mine]")) { O.own = true; location.hash = "own"; return; }
  const b = e.target.closest("[data-reset]"), button = (what, name, main) => `<button class="btn${main ? " main" : ""}" data-reset="${what}">${esc(name)}</button>`;
  if (!b) return;
  const what = b.dataset.reset, say = (text, buttons) => { $("l-reset").innerHTML = text ? `<div class="note"><p>${esc(text)}</p><p class="tools">${buttons}</p></div>` : ""; $("l-reset").querySelector("button")?.focus({ preventScroll: true }); };
  if (what === "ask") return say(txt("reset.sure"), button("yes", txt("reset.yes"), true) + button("no", txt("reset.no")));
  if (what === "no") return say("");
  if (what === "yes") {
    beforeReset = structuredClone(progressNow());
    putProgress({ known: {}, seen: 0, code: {}, train: { done: {}, right: 0, total: 0, streak: 0, best: 0, mix: {} } });
    return say(txt("reset.done"), button("undo", txt("copy.undo")));
  }
  putProgress(beforeReset);
});

/* ---------- the check: one question at a time ---------- */
// Is there such a thing. An old record may name what is not here any more.
function exists(id) {
  const cut = id.indexOf("-"), kind = id.slice(0, cut), name = id.slice(cut + 1);
  const home = { p: P, m: D.moves, concept: D.concepts, struct: AX().structs, frame: D.engines, syntax: X.syntax.pieces }[kind];
  return home ? name in home : kind === "how" ? !!AX()[name]?.how : spotOf(id)?.lc === +kind && addressOf(+kind, spotOf(id).axis, spotOf(id).knob || spotOf(id).swap) === id;
}
// The words of a thing: what is asked and what is hidden. Null for an address that is not here any more.
function faceOf(id) {
  if (!exists(id)) return null;
  const cut = id.indexOf("-"), kind = id.slice(0, cut), name = id.slice(cut + 1), picture = (file) => `<img class="cardpic" src="${src(file)}" alt="">`;
  if (kind === "p") return { name: pname(name), ask: txt("study.works"), front: picture(name), back: () => `<p><b>${esc(X.patterns[name].check)}</b></p>${stepsHow(name)}` };
  if (kind === "m") return { name: X.moves[name].name, ask: txt("check.explain"), front: "", back: () => `<p>${esc(X.moves[name].idea)}</p><p><b>${esc(txt("moves.when"))}</b> ${esc(X.moves[name].when)}</p><pre>${D.moves[name].slice(0, 3).map(([, line]) => esc(line)).join("\n")}</pre>` };
  if (kind === "concept") return { name: X.concepts[name].name, ask: txt("check.explain"), front: "", back: () => `<p>${esc(X.concepts[name].idea)}</p>` };
  if (kind === "how") return { name: AX()[name].name, ask: txt("check.how"), front: "", back: () => `<p>${esc(AX()[name].how)}</p>` };
  if (kind === "struct") return { name: AX().structs[name].name, ask: txt("check.when"), front: picture("struct-" + name), back: () => `<p>${esc(AX().structs[name].when)}</p>` };
  if (kind === "frame") {
    const n = D.path.find((x) => D.recipes[x]?.engine === name);
    return { name: txt("know.frame", { name: pname(name) }), ask: txt("check.frame"), front: "", back: () => `<pre>${asIf(n, () => codeOf(D.recipes[n])).filter(([line, , all]) => line && owners(D.recipes[n], all)[0] === "shared").map(([line]) => esc(line)).join("\n")}</pre>` };
  }
  if (kind === "syntax") {
    const kit = D.code[progs.find((p) => p === U.prog && D.code[p].syntax[name]) ?? progs.find((p) => D.code[p].syntax[name])], piece = kit.syntax[name];
    return { name: X.syntax.pieces[name].name, ask: txt("check.prints"), front: `<pre>${esc(piece.code.trim())}</pre>`, back: () => `<pre class="gives">${esc(piece.gives.trim())}</pre><p>${esc(X.syntax.pieces[name].what)}</p>${partsOf(name, true)}` };
  }
  const { lc: n, axis, knob } = spotOf(id), c = asIf(n, () => subject()), front = `<p class="sheet">${esc(c.text)}</p>`, title = `${n}. ${byLc[n].title}`;
  if (knob) return { name: title, ask: kname(c.e, knob), front, back: () => knobBody(n, knob) };
  if (axis === "code") return { name: title, ask: txt("check.write"), front, back: () => `<pre>${shownCode(n).map(esc).join("\n")}</pre>` };
  if (axis === "swap") return { name: title, ask: AX().swap.ask, front: front + `<ul>${swapsOf(n).map((s) => `<li>${num(s.edits[0][0])} → <b>${num(s.edits[0][1])}</b></li>`).join("")}</ul>`,
    back: () => swapsOf(n).map((s) => `<p><b>${num(s.edits[0][1])}</b>: ${esc(bends(s) ? txt("one.turned") : txt("one.broken"))}. ${esc(X.swaps[s.id])}</p>`).join("") };
  return { name: title, ask: AX()[axis].ask, front, back: () => asIf(n, () => `<h2>${esc(bigOf(c, axis))}</h2>${bodies[axis](c).reverse().join("")}`) };
}

/* questions with answers to choose from */
const knobIn = (step) => (step.startsWith("k-") ? step.slice(2) : "");
const axisIn = (step) => (knobIn(step) ? "cond" : step);
// The questions of one thing. Nothing here means: recall it and say yourself whether you did.
function quizOf(id) {
  const to = /^\d/.test(id) && spotOf(id), r = to && D.recipes[to.lc];
  if (!to) return [];
  if (to.axis === "cond") return (to.knob ? [to.knob] : r ? asksOf(to.lc) : []).map((k) => "k-" + k);
  return ["pattern", "struct", "sub", "cache"].includes(to.axis) || (to.axis === "loops" && A.facts[to.lc].loops) || (to.axis === "time" && speedOf(byLc[to.lc].text)) ? [to.axis] : [];
}
const rightOf = (n, step) => ({ pattern: () => byLc[n].main, time: () => speedOf(byLc[n].text).row, struct: () => A.facts[n].struct[0], loops: () => A.facts[n].loops.join(), sub: () => A.facts[n].sub, cache: () => A.facts[n].cache })[step]?.() ?? D.recipes[n].knobs[knobIn(step)];
const turned = (list, by) => list.map((_, i) => list[(i + by) % list.length]);                        // the right answer must not always be the first
function optionsOf(c, step) {
  const { n, r } = c, right = rightOf(n, step), four = (all) => all.filter((v) => v === right || all.filter((x) => x !== right).slice(0, 3).includes(v));
  if (step === "pattern") {
    const kin = (p) => (c.e && serves[p] === c.e) || p === c.e || byLc[n].also.includes(p) || p === right;
    const rest = [...new Set([...Object.keys(c.res.found).flatMap((k) => M[k].for), ...c.res.order])].filter((p) => !kin(p)).slice(0, 3);
    return Object.keys(P).filter((p) => p === right || rest.includes(p)).map((p) => ({ v: p, label: pname(p), sub: X.patterns[p].check, pic: p }));
  }
  if (step === "time") return Object.keys(A.time).map((v) => ({ v, label: AX().speeds[v].name }));
  if (step === "struct") return four(turned(A.struct.filter((v) => v === right || !A.facts[n].struct.includes(v)), n % 5)).map((v) => ({ v, label: AX().structs[v].name, pic: "struct-" + v }));
  if (step === "sub" || step === "cache") return four(turned(Object.keys(A[step]), n % 4)).map((v) => ({ v, label: AX()[SORTS[step]][v].name }));
  if (step === "loops") {
    const keys = [...new Set(ALL.filter((m) => A.facts[m].loops).map((m) => rightOf(m, "loops")))].sort(), at = Math.min(Math.max(0, keys.indexOf(right) - 1 - (n % 2)), keys.length - 4);
    return keys.slice(at, at + 4).map((v) => ({ v, label: loopsName(v) }));
  }
  return Object.keys(D.engines[r.engine].knobs[knobIn(step)]).map((v) => ({ v, label: kvalue(r.engine, knobIn(step), v, namesIn(n)) }));
}
function answerOf(c, step, picked) {
  const knob = knobIn(step), words = said(c, marksOf(c, axisIn(step), knob)), name = optionsOf(c, step).find((o) => o.v === picked)?.label, right = picked === rightOf(c.n, step);
  return `<details class="step" open><summary><span class="small soft">${esc(knob ? kname(c.e, knob) : AX()[step].name)}</span> <b>${esc(optionsOf(c, step).find((o) => o.v === rightOf(c.n, step)).label)}</b></summary><div class="found"><p><b>${esc(right ? txt("card.right") : txt("card.differs", { picked: name }))}</b></p>
    <p>${esc(words.length ? txt("look.words", { words: quotes(words) }) : txt("look.silent"))}</p>${right ? "" : asIf(c.n, () => (knob ? knobBody(c.n, knob) : bodies[step](c).reverse().join("")))}</div></details>`;
}

const Q = { p: "", list: [], i: 0, exam: false, got: {}, shown: false, done: [] };       // the check that is going on
const groupOf = (id) => id.slice(0, id.indexOf("-"));             // the number of a problem, or the kind of a thing
function startCheck(p = "", early = false) {
  const known = Object.fromEntries(Object.entries(knownNow()).filter(([id]) => exists(id))), away = !p && longAway(known, store.get("seen", 0), today());
  const mine = p && Object.fromEntries(Object.entries(known).filter(([id]) => id === "p-" + p || ownOf(p).includes(+groupOf(id))));
  const list = p ? mixed(oldest(mine).slice(0, SIZE), groupOf) : away ? exam(known, groupOf, today()) : early || dueNow(known, today()).length ? sitting(known, groupOf, today()) : [];
  Object.assign(Q, { p, list, i: 0, exam: away, got: {}, shown: false, done: [] });
}
function drawCheck() {
  const known = knownNow(), all = oldest(known).filter(exists), due = all.filter((id) => known[id].due <= today()), id = Q.list[Q.i];
  $("k-title").textContent = Q.exam ? txt("check.exam") : Q.p ? `${txt("check.title")}: ${pname(Q.p)}` : txt("check.title");
  $("k-now").innerHTML = id ? questionOf(id) : Q.done.length ? scoreOf(due.length) : !all.length ? `<p>${esc(txt("check.none"))}</p><p class="tools"><a class="btn main" href="#learn">${esc(txt("learn.title"))}</a></p>`
    : `<p>${esc(txt("check.rest", { when: inDays(known[all[0]].due - today()) }))}</p><p class="tools"><button class="btn" data-early>${esc(txt("check.early"))}</button></p>`;
  $("k-all").hidden = !all.length || !!id;
  $("k-list").innerHTML = id ? "" : all.map((x) => { const f = faceOf(x); return `<li><a href="#${x}"><b>${esc(f.name)}</b><span class="small soft">${esc(f.ask)}</span></a><span class="small soft">${esc(inDays(known[x].due - today()))}</span></li>`; }).join("");
}
function questionOf(id) {
  const face = faceOf(id), steps = quizOf(id), now = steps.find((x) => !(x in Q.got)), n = steps.length && spotOf(id).lc, c = n && asIf(n, () => subject()), knob = now && knobIn(now), at = txt("check.at", { n: Q.i + 1, all: Q.list.length });
  const options = now && `<div class="options">${optionsOf(c, now).map((o) => `<button class="btn" data-pick="${o.v}">${o.pic ? `<img src="${src(o.pic)}" alt="">` : ""}<span><b>${esc(o.label)}</b>${o.sub ? `<span class="small">${esc(o.sub)}</span>` : ""}</span></button>`).join("")}</div>`;
  const last = Object.keys(Q.got).pop(), answers = last ? steps.filter((x) => x in Q.got && (!now || x === last)).map((x) => answerOf(c, x, Q.got[x])).join("") : "", good = Q.done.at(-1)?.[1];
  return `${dashes(Q.list.length, Q.i, at)}<p class="small soft">${esc(at)}</p><article class="card"><p class="small soft">${esc(face.name)}</p><h2>${esc(face.ask)}</h2>${face.front}${
    steps.length ? `${answers}${now ? `${knob && steps.length > 1 ? `<h3>${esc(kname(c.e, knob))}</h3>` : ""}${options}` : `<p class="note">${esc(good ? txt("check.good", { when: inDays(knownNow()[id].due - today()) }) : txt("check.lost"))}</p><p class="tools"><button class="btn main" data-next>${esc(txt("learn.further"))}</button></p>`}`
    : Q.shown ? `<div class="back">${face.back()}</div><p class="tools"><button class="btn" data-recall="no">${esc(txt("check.no"))}</button><button class="btn main" data-recall="yes">${esc(txt("check.yes"))}</button></p>` : `<p class="tools"><button class="btn main" data-show>${esc(txt("check.show"))}</button></p>`}</article>`;
}
function scoreOf(left) {
  const good = Q.done.filter(([, ok]) => ok).length, lost = Q.done.filter(([, ok]) => !ok).map(([id]) => id);
  return `<h2>${esc(txt("check.score", { n: good, all: Q.done.length }))}</h2>${lost.length ? `<p>${esc(txt("check.back"))}</p><ul class="lost">${lost.map((id) => { const f = faceOf(id); return `<li><a href="#${homeOf(id) || id}">${esc(f.name)}</a> <span class="small soft">${esc(f.ask)}</span></li>`; }).join("")}</ul>` : `<p>${esc(txt("check.clean"))}</p>`}${Q.exam ? `<p class="small soft">${esc(txt("check.spread"))}</p>` : ""}
    <p class="tools"><a class="btn main" href="#learn">${esc(txt("learn.title"))}</a>${left ? `<button class="btn" data-more>${esc(txt("check.more", { n: left }))}</button>` : ""}</p>`;
}
function settle(id, good) {
  keepKnown({ ...knownNow(), [id]: recall(knownNow()[id], good, today()) }, !Q.exam);
  Q.done.push([id, good]);
}
function nextQuestion() {
  Object.assign(Q, { i: Q.i + 1, got: {}, shown: false });
  if (Q.exam && Q.i === Q.list.length) keepKnown(spread(knownNow(), Q.done.filter(([, ok]) => !ok).map(([id]) => groupOf(id)), groupOf, today()));
}
$("k-now").addEventListener("click", (e) => {
  const on = (name) => e.target.closest(`[data-${name}]`), id = Q.list[Q.i];
  if (on("early") || on("more")) startCheck("", true);
  else if (on("show")) Q.shown = true;
  else if (on("recall")) { settle(id, on("recall").dataset.recall === "yes"); nextQuestion(); }
  else if (on("next")) nextQuestion();
  else if (on("pick")) {
    const steps = quizOf(id), n = spotOf(id).lc;
    Q.got[steps.find((x) => !(x in Q.got))] = on("pick").dataset.pick;
    if (steps.every((x) => x in Q.got)) settle(id, steps.every((x) => Q.got[x] === rightOf(n, x)));
  } else return;
  const stay = on("show") || on("pick");
  drawCheck();
  if (!stay) scrollTo(0, 0); else if (on("pick")) $("k-now").querySelector(".step:last-of-type").scrollIntoView({ block: "nearest" });
  $("k-now").querySelector("[data-next], [data-recall=yes], [data-show], [data-pick]")?.focus({ preventScroll: true });
});
