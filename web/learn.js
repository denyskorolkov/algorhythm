/* Learning goes through the problems in one order, and through the same steps in each. A step has things to know: some are the same in many problems
   (a piece of syntax, how a pattern works, the frame of the code), one is its own. The reader says "I know it" once, and it folds into one line everywhere.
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
  remindLater();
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
const walkSteps = (n) => STEPS.filter((step) => (step !== "loops" || A.facts[n].loops) && (step !== "syntax" || piecesOf(n).length) && (step !== "terms" || termsOf(n).length) && (step !== "cost" || A.facts[n]?.time) && (step !== "talk" || A.facts[n]));
const sharedOf = (n, step) => ({
  syntax: () => piecesOf(n).map((id) => "syntax-" + id),
  terms: () => termsOf(n).map((t) => "term-" + t),
  pattern: () => ["how-pattern", "p-" + MAIN[n]],
  struct: () => ["how-struct", ...A.facts[n].struct.map((kind) => "struct-" + kind)],
  code: () => [...(D.recipes[n] ? ["frame-" + D.recipes[n].engine] : []), ...conceptsOf([n]).map((id) => "concept-" + id)],
  talk: () => ["talk-" + n],
}[step] ?? (() => ["how-" + step]))();
// The terms of a problem are its second step, shared with other problems like Syntax.
const termsOf = (n, step) => Object.keys(D.terms).filter((t) => (!step || D.terms[t].step === step) && D.terms[t].lcs.includes(+n));
const argsText = (n, args) => D.tests[n].args.map((a, i) => `${a.split(":")[0]} = ${JSON.stringify(args[i]).replaceAll(",", ", ")}`).join(", ");
// [kind, question, answer]: put together from what the page knows about the problem, so every problem has them in every language.
function talkOf(n) {
  const p = byLc[n].main, f = A.facts[n], s = f.struct[0], swap = swapsOf(n).find((x) => X.swaps[x.id]), small = D.tests[n].methods ? [] : D.ladder[n]?.steps.slice(0, 2) ?? [];
  return [
    ["pattern", txt("talk.pattern"), `${pname(p)}. ${X.patterns[p].why}`],
    ["invariant", txt("talk.invariant"), X.patterns[p].invariant],
    s !== "few" && ["struct", txt("talk.struct"), `${AX().structs[s].name}. ${AX().structs[s].when}`],
    ["time", txt("talk.time"), `${f.time}. ${txt("talk.keeps")} ${AX().keeps[n]}`],
    small.length && ["edge", txt("talk.edge"), small.map((x) => `${argsText(n, x.args)} → ${JSON.stringify(x.want).replaceAll(",", ", ")}`).join("; ")],
    swap && ["swap", txt("talk.swap", { edits: swap.edits.map(([a, b]) => `«${a}» → «${b}»`).join(", ") }), `${txt(bends(swap) ? "one.turned" : "one.broken")}. ${X.swaps[swap.id]}`],
  ].filter(Boolean);
}
const OWNLESS = ["syntax", "terms", "talk"];        // steps with no address of their own to mark: shared with other problems, or one block like the interview
const itemsOf = (n, step) => [...sharedOf(n, step), ...(OWNLESS.includes(step) ? [] : [`${n}-${step}`])];
const openIn = (n, step) => itemsOf(n, step).filter((id) => !knows(knownNow()[id]));
const doneIn = (n) => walkSteps(n).filter((step) => !openIn(n, step).length);
const openStep = (n) => walkSteps(n).find((step) => openIn(n, step).length);
// What came back is shown only in a problem that was begun: a forgotten piece of advice is shared by all of them, but nothing was lost where nothing was learned.
const begun = (n) => Object.keys(knownNow()).some((id) => id.startsWith(n + "-"));
const lostIn = (n) => !begun(n) ? [] : walkSteps(n).filter((step) => itemsOf(n, step).some((id) => knownNow()[id]?.box < 0));
// A problem is passed when its own steps are known. What it shares with others can come back without taking it away.
const passed = (n) => !openStep(n);                 // every step is marked, the shared pieces and the interview too
const listFor = (p) => (P[p] ? ownOf(p) : D.path);
const firstOpen = (list) => list.find(openStep);
const homeOf = (id) => { if (id.startsWith("term-")) { const t = D.terms[id.slice(5)]; return t ? addressOf(D.path.find((n) => t.lcs.includes(n)), t.step) : ""; } if (id.startsWith("talk-")) return addressOf(+id.slice(5), "time"); for (const n of D.path) for (const step of walkSteps(n)) if (itemsOf(n, step).includes(id)) return addressOf(n, step); return id.startsWith("how-") ? addressOf(D.path[0], id.slice(4)) : ""; };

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
    b.closest(".term, .pieces article, .share")?.classList.toggle("known", on);
  }
  if ($("y-known")) $("y-known").innerHTML = syntaxCount();
  if ($("m-known")) $("m-known").innerHTML = termsCount();
}
document.addEventListener("click", (e) => {
  const keep = e.target.closest("[data-keep]"), link = e.target.closest("[data-link]");
  if (keep) {
    const id = keep.dataset.keep, on = keep.getAttribute("aria-pressed") !== "true";
    mark([id], on);
    delete O.flips[id];
    if (on && "concept-" + O.concept === id) O.concept = "";
    if (!keep.closest("#v-one")) { if (on) keep.closest(".share")?.querySelector("details").removeAttribute("open"); return drawKept(); }
    drawOne();                                                   // the section folds where it stands
    $("v-one").querySelector(`[data-keep="${id}"]`)?.focus({ preventScroll: true });
  }
  if (link) navigator.clipboard.writeText(location.href.replace(/#.*/, "") + "#" + link.dataset.link).then(() => txt("know.copied"), () => txt("know.nolink")).then((said) => {
    link.textContent = said;
    setTimeout(() => { link.textContent = txt("know.link"); }, 1600);
  });
});

/* "Not clear": a reader marks a part whose explanation did not land, with a comment if they like. It goes to the sync server
   with the address of the part, the page and the words, and nothing else: no sync code, no progress. A page saved to disk cannot send it. */
const unclearOn = () => !!D.sync && /^https?:$/.test(location.protocol);
const unclearSay = (id) => (store.get("unclear", {})[id] ? txt("fb.again") : txt("fb.mark"));
const unclearButton = (id) => (unclearOn() ? `<button data-unclear="${id}">${esc(unclearSay(id))}</button>` : "");
const unclearRow = (id) => (unclearOn() ? `<p class="keeps unclear">${unclearButton(id)}</p>` : "");
document.addEventListener("click", (e) => {
  const open = e.target.closest("[data-unclear]"), cancel = e.target.closest("[data-unclear-cancel]");
  if (cancel) return cancel.closest("form").remove();
  if (!open) return;
  const id = open.dataset.unclear, row = open.closest("p");
  if (row.parentElement.querySelector(`[data-unclear-form="${id}"]`)) return;
  row.insertAdjacentHTML("afterend", `<form class="unclear-form" data-unclear-form="${id}"><label for="uc-${id}">${esc(txt("fb.what"))}</label>
    <textarea id="uc-${id}" maxlength="1000" rows="3" placeholder="${esc(txt("fb.hint"))}"></textarea>
    <p class="keeps"><button type="submit">${esc(txt("fb.send"))}</button><button type="button" data-unclear-cancel>${esc(txt("fb.cancel"))}</button></p>
    <p class="small soft">${esc(txt("fb.who"))}</p></form>`);
  row.nextElementSibling.querySelector("textarea").focus();
});
document.addEventListener("submit", async (e) => {
  const form = e.target.closest("[data-unclear-form]");
  if (!form) return;
  e.preventDefault();
  const id = form.dataset.unclearForm, send = form.querySelector("[type=submit]"), said = form.querySelector(".fb-said");
  send.disabled = true; send.textContent = txt("fb.sending");
  const r = await fetch(`${D.sync}/v1/feedback`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ section: "algorithms", block: id, lang: U.lang, page: location.hash.slice(1).replace(/[^\w.:#-]/g, "").slice(0, 100), text: form.querySelector("textarea").value }) }).catch(() => null);
  if (!r?.ok) {
    send.disabled = false; send.textContent = txt("fb.send");
    return said ? null : send.closest("p").insertAdjacentHTML("afterend", `<p class="small fb-said" role="alert">${esc(txt("fb.failed"))}</p>`);
  }
  store.set("unclear", { ...store.get("unclear", {}), [id]: today() });
  form.outerHTML = `<p class="small" role="status">${esc(txt("fb.thanks"))}</p>`;
  for (const b of document.querySelectorAll(`[data-unclear="${id}"]`)) b.textContent = unclearSay(id);
});

/* a step is a row of sections, always in the same order. What is known folds into one line on its own place, a tap opens it again */
const opens = (id) => O.flips[id] ?? !knows(knownNow()[id]);      // flips = what the reader opened or closed on this step
const card = (id, inside) => `<article class="share${knows(knownNow()[id]) ? " known" : ""}">${inside}<p class="keeps">${keepButton(id)}</p></article>`;
const block = (id, title, body) => card(id, `<details data-block="${id}"${opens(id) ? " open" : ""}><summary>${esc(title)}</summary><div class="in">${body}${unclearRow(id)}</div></details>`);
// What a term means, the same on a small case, and where to read more: Wikipedia, or a pattern page of the site.
const termMore = (t) => (D.terms[t].page ? `<a href="#p-${D.terms[t].page}">${esc(txt("look.page", { name: pname(D.terms[t].page) }))}</a>`
  : `<a href="${esc(X.terms[t].wiki)}" target="_blank" rel="noopener">${esc(X.terms[t].wiki.startsWith(`https://${U.lang}.`) ? txt("terms.wiki") : txt("terms.wikien"))}</a>`);
// A picture of the example, when there is one. It is a file next to the page: a copy saved to disk goes without it.
const termPic = (t) => (D.termpics[t] && /^https?:$/.test(location.protocol) ? `<img class="tpic" src="img/terms/${t}.webp" width="${D.termpics[t][0]}" height="${D.termpics[t][1]}" alt="" loading="lazy">` : "");
const termBody = (t) => `<div class="tfig">${termPic(t)}<div><p>${esc(X.terms[t].what)}</p><p class="example"><b>${esc(txt("terms.example"))}</b> ${esc(X.terms[t].example)}</p></div></div>`;
function sharedBlock(id, n) {
  const cut = id.indexOf("-"), kind = id.slice(0, cut), name = id.slice(cut + 1);
  if (kind === "concept") return conceptBox(name, [n]);
  if (kind === "talk") return talkBox(n);
  if (kind === "term") return block(id, X.terms[name].name, `${D.terms[name].cost ? `<p><code>${esc(D.terms[name].cost)}</code></p>` : ""}${termBody(name)}<p class="tlinks">${termMore(name)}<a href="#${id}">${esc(txt("terms.open"))}</a></p>`);
  if (kind === "syntax") {
    const { code, gives, re } = D.code[U.prog].syntax[name], line = shownCode(n).find((x) => new RegExp(re).test(x));
    return block(id, X.syntax.pieces[name].name, `<code class="seen">${esc(line.trim())}</code><p>${esc(X.syntax.pieces[name].what)}</p><details><summary>${esc(txt("syntax.example"))}</summary><pre>${esc(code.trim())}</pre><p class="small soft">${esc(txt("syntax.prints"))}</p><pre class="gives">${esc(gives.trim())}</pre>${partsOf(name, true)}</details><p><a href="#syntax-${name}">${esc(txt("syntax.open"))}</a></p>`);
  }
  if (kind === "p") return block(id, txt("study.works"), `${stepsHow(name)}<p><a href="#p-${name}">${esc(txt("look.page", { name: pname(name) }))}</a></p>`);
  if (id === "how-time") return block(id, txt("look.how"), `<p>${esc(AX().time.how)}</p>${speedRows(speedOf(byLc[n].text)?.row)}<p><a href="#speeds-top">${esc(txt("speeds.all"))}</a></p>`);
  return kind === "struct" ? block(id, AX().structs[name].name, `<p>${esc(AX().structs[name].when)}</p>`) : block(id, txt("look.how"), `<p>${esc(AX()[name].how)}</p>`);
}
// The last step, the questions of an interview: answer aloud, then open the answer. Optional, like the terms.
// Key words of an answer, underlined: the strong ones carry it (the pattern, the structure, the bound), the light ones help (the words of its invariant).
function keyWords(n) {
  const f = A.facts[n], s = f.struct[0], strong = [pname(byLc[n].main), s !== "few" && AX().structs[s].name, f.time].filter(Boolean);
  return { strong, light: lightWords() };
}
// The interview terms in either language, as they are said: a name of two words, the English and the local, gives both.
let LIGHT;
const lightWords = () => (LIGHT ??= Object.values(X.terms).flatMap((t) => t.name.split(/,\s*/)).filter((w) => w.length > 3));
function keyMarked(text, n) {
  const { strong, light } = keyWords(n), all = [...strong.map((w) => [w, "k1"]), ...light.map((w) => [w, "k2"])].sort((a, b) => b[0].length - a[0].length), low = text.toLowerCase();
  const big = /O\([^)]*\)/g, marks = [];
  for (const [w, cls] of all) { const at = low.indexOf(w.toLowerCase()); if (at >= 0 && !marks.some(([a, b]) => at < b && at + w.length > a)) marks.push([at, at + w.length, cls]); }
  for (const m of text.matchAll(big)) if (!marks.some(([a, b]) => m.index < b && m.index + m[0].length > a)) marks.push([m.index, m.index + m[0].length, "k1"]);
  marks.sort((a, b) => a[0] - b[0]);
  let out = "", at = 0;
  for (const [a, b, cls] of marks) { out += esc(text.slice(at, a)) + `<u class="${cls}">${esc(text.slice(a, b))}</u>`; at = b; }
  return out + esc(text.slice(at));
}
// Every question offers its answer among the answers to the same question in other problems; the pick opens the answer.
function talkOptions(n, k, right) {
  if (k === "edge") return [];
  const answer = (m) => talkOf(m).find(([x]) => x === k)?.[2], seen = new Set([right]);
  const others = D.path.filter((m) => m !== n && byLc[m].main !== byLc[n].main && answer(m) && !seen.has(answer(m)) && seen.add(answer(m))).map(answer);
  return amongFour(right, others, `talk/${n}/${k}`);
}
const talkBox = (n) => block("talk-" + n, txt("talk.title"), `<p class="small soft">${esc(txt("talk.note"))}</p>${talkOf(n).map(([k, q, a]) => {
  const opts = talkOptions(n, k, a);
  if (!opts.length) return `<details class="qa"><summary>${esc(q)}</summary><p>${keyMarked(a, n)}</p></details>`;
  return `<div class="qa" data-qa><p class="qq">${esc(q)}</p><div class="qaopts">${opts.map((o) => `<button class="opt" data-qa-pick${o === a ? ' data-right=""' : ""}>${esc(o)}</button>`).join("")}</div><p class="qans" hidden>${keyMarked(a, n)}</p></div>`;
}).join("")}`);
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-qa-pick]"); if (!b) return;
  const box = b.closest("[data-qa]");
  // The right answer stays where it was and gets its key words underlined
  box.querySelectorAll("[data-qa-pick]").forEach((x) => { x.disabled = true; if (x.hasAttribute("data-right")) { x.classList.add("right"); x.innerHTML = box.querySelector(".qans").innerHTML; } });
  if (!b.hasAttribute("data-right")) b.classList.add("wrong");
});
const sharedBlocks = (n, step) => sharedOf(n, step).filter((id) => !id.startsWith("frame-")).map((id) => sharedBlock(id, n)).join("");
// The frame of the code: grey lines that every problem of the family has. Once it is known, they fold, and come back when its section is opened.
const frameId = (r) => "frame-" + r.engine;
const frameFolds = (r) => knows(knownNow()[frameId(r)]) && !opens(frameId(r));
const frameBlock = (r) => block(frameId(r), txt("know.frame", { name: pname(r.engine) }), `<p>${esc(txt("know.framenote", { n: Object.values(D.recipes).filter((x) => x.engine === r.engine).length }))}</p>`);

/* from step to step */
const listNow = () => listFor(O.from);
const stepAfter = (n, step) => { const steps = walkSteps(n); return steps.slice(steps.indexOf(step) + 1).find((x) => openIn(n, x).length); };
// The next problem with something to learn. After the last one it starts from the beginning, where something was left.
function problemAfter(n) { const list = listNow(), at = list.indexOf(n); return firstOpen([...list.slice(at + 1), ...list.slice(0, Math.max(at, 0))]); }
function nextButtons(c) {
  if (c.own || O.swap || !walkSteps(c.n).includes(O.axis)) return "";
  const open = openIn(c.n, O.axis), to = stepAfter(c.n, O.axis), next = to ? AX()[to].name : byLc[problemAfter(c.n)]?.title ?? txt("learn.finish"), left = to ? [] : walkSteps(c.n).filter((x) => x !== O.axis && openIn(c.n, x).length);
  return `<p class="tools">${open.length ? `<button class="btn main" data-on="know">${esc(txt("learn.know"))}</button><button class="btn flat" data-on="skip">${esc(txt("learn.skip"))}</button>` : `<button class="btn main" data-on="skip">${esc(txt("learn.further"))}</button>`}${knownIn(c.n).length ? `<a class="btn flat" href="#check-${c.n}">${esc(txt("check.mine"))}</a>` : ""}</p>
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
  const ids = ["p-" + p, ...ownOf(p).flatMap((n) => walkSteps(n).filter((step) => !OWNLESS.includes(step)).map((step) => `${n}-${step}`))];
  return [ids.filter((id) => knows(knownNow()[id])).length, ids.length];
}

/* the page of learning */
let wholePath = false;
function drawLearn() {
  $("learnpic").src = src("learn");
  drawRemind();
  const known = knownNow(), met = D.path.filter(passed), place = firstOpen(D.path), at = D.path.indexOf(place), due = dueNow(known, today()).filter(exists).length, away = longAway(known, store.get("seen", 0), today()), level = LEVELS(), any = oldest(known).length;
  const go = (main) => (place ? `<a class="btn${main ? " main" : ""}" href="#${addressOf(place, openStep(place))}">${esc(any ? txt("learn.on") : txt("learn.start"))}</a>` : "");
  const stop = place ? `<p class="stop"><span class="small soft">${esc(txt("learn.at", { n: at + 1, all: D.path.length, name: AX()[openStep(place)].name }))}</span><b>${place}. ${esc(byLc[place].title)}</b></p>` : `<p class="stop"><b>${esc(txt("learn.all"))}</b></p>`;
  // First what is known is asked, so that learning starts from what was forgotten.
  $("today").innerHTML = due ? `<p class="stop"><span class="small soft">${esc(away ? txt("check.away", { n: today() - store.get("seen", 0) }) : txt("check.first"))}</span><b>${esc(away ? txt("check.exam") : txt("check.due", { n: due }))}</b></p><p class="tools"><a class="btn main" href="#check">${esc(away ? txt("check.startexam") : txt("check.start"))}</a></p>${stop}<p class="tools">${go(false)}</p>`
    : `${stop}<p class="tools">${go(true)}${any ? `<a class="btn" href="#check">${esc(txt("check.title"))}</a>` : ""}</p>`;
  drawCopy();
  const from = Math.min(Math.max(0, at - 2), D.path.length - 8), rows = wholePath || !place ? D.path : D.path.slice(from, from + 8);
  const state = (n) => { const lost = lostIn(n), done = doneIn(n).length, all = walkSteps(n).length; return lost.length ? ". " + txt("learn.lost", { list: lost.map((x) => AX()[x].name) }) : passed(n) ? ", " + txt("learn.passed") : done ? ". " + txt("learn.steps", { n: done, all }) : ", " + level[byLc[n].level]; };
  $("path").innerHTML = `<p class="small soft">${esc(txt("learn.met", { n: met.length, all: D.path.length }))}</p><div class="steps whole" aria-hidden="true">${D.path.map((n) => `<i class="${n === place ? "now " : ""}${passed(n) ? "past" : lostIn(n).length ? "lost" : ""}"></i>`).join("")}</div><ol class="path">${rows.map((n) => { const ok = passed(n); return `<li value="${D.path.indexOf(n) + 1}" class="${ink(MAIN[n])}${n === place ? " here" : ok ? " past" : ""}"${n === place ? ' aria-current="step"' : ""}><span class="nth">${ok ? `<span role="img" aria-label="${esc(txt("learn.passed"))}">✓</span>` : D.path.indexOf(n) + 1}</span><img src="${src(MAIN[n])}" alt=""><span><a href="#${n}">${esc(byLc[n].title)}</a><span class="small soft">LeetCode ${n}, ${esc(pname(MAIN[n]))}${esc(state(n))}</span></span></li>`; }).join("")}</ol>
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
  if (kind === "talk") return D.path.includes(+name);
  const home = { p: P, m: D.moves, concept: D.concepts, struct: AX().structs, frame: D.engines, syntax: X.syntax.pieces, term: D.terms }[kind];
  return home ? name in home : kind === "how" ? !!AX()[name]?.how : spotOf(id)?.lc === +kind && addressOf(+kind, spotOf(id).axis, spotOf(id).knob || spotOf(id).swap) === id;
}
// The kit that has this piece of syntax: the language of the reader, or the first one with it.
const kitWith = (name) => D.code[progs.find((p) => p === U.prog && D.code[p].syntax[name]) ?? progs.find((p) => D.code[p].syntax[name])].syntax;
// The words of a thing: its name, what is asked, and back() = what to read again after a mistake. Null for an address that is not here any more.
function faceOf(id) {
  if (!exists(id)) return null;
  const cut = id.indexOf("-"), kind = id.slice(0, cut), name = id.slice(cut + 1);
  if (kind === "p") return { name: pname(name), ask: txt("study.works"), pic: name, back: () => `<p><b>${esc(X.patterns[name].check)}</b></p>${stepsHow(name)}` };
  if (kind === "m") return { name: X.moves[name].name, ask: txt("check.idea"), back: () => `<p>${esc(X.moves[name].idea)}</p><p><b>${esc(txt("moves.when"))}</b> ${esc(X.moves[name].when)}</p><pre>${D.moves[name].slice(0, 3).map(([, line]) => esc(line)).join("\n")}</pre>` };
  if (kind === "term") return { name: X.terms[name].name, ask: txt("check.idea"), back: () => `<p>${esc(X.terms[name].what)}</p>` };
  if (kind === "talk") return { name: `${name}. ${byLc[name].title}`, ask: txt("talk.title"), back: () => talkOf(+name).filter(([k]) => k !== "edge").map(([, q, a]) => `<p><b>${esc(q)}</b> ${esc(a)}</p>`).join("") };
  if (kind === "concept") return { name: X.concepts[name].name, ask: txt("check.idea"), back: () => `<p>${esc(X.concepts[name].idea)}</p>` };
  if (kind === "how") return { name: AX()[name].name, ask: txt("check.how"), back: () => `<p>${esc(AX()[name].how)}</p>` };
  if (kind === "struct") return { name: AX().structs[name].name, ask: txt("check.when"), pic: "struct-" + name, back: () => `<p>${esc(AX().structs[name].when)}</p>` };
  if (kind === "frame") {
    const n = D.path.find((x) => D.recipes[x]?.engine === name);
    return { name: txt("know.frame", { name: pname(name) }), ask: txt("check.frame"), back: () => `<pre>${asIf(n, () => codeOf(D.recipes[n])).filter(([line, , all]) => line && owners(D.recipes[n], all)[0] === "shared").map(([line]) => esc(line)).join("\n")}</pre>` };
  }
  if (kind === "syntax") {
    const piece = kitWith(name)[name];
    return { name: X.syntax.pieces[name].name, ask: txt("check.piece"), back: () => `<pre>${esc(piece.code.trim())}</pre><p class="small soft">${esc(txt("syntax.prints"))}</p><pre class="gives">${esc(piece.gives.trim())}</pre>${partsOf(name, true)}` };
  }
  const { lc: n, axis, knob } = spotOf(id), c = asIf(n, () => subject()), title = `${n}. ${byLc[n].title}`;
  if (knob) return { name: title, ask: kname(c.e, knob), back: () => knobBody(n, knob) };
  if (axis === "code") return { name: title, ask: txt("check.code"), back: () => `<pre>${shownCode(n).map(esc).join("\n")}</pre>` };
  if (axis === "swap") return { name: title, ask: AX().swap.ask, back: () => swapsOf(n).map((s) => `<p><b>${num(s.edits[0][1])}</b>: ${esc(bends(s) ? txt("one.turned") : txt("one.broken"))}. ${esc(X.swaps[s.id])}</p>`).join("") };
  return { name: title, ask: AX()[axis].ask, back: () => asIf(n, () => `<h2>${esc(bigOf(c, axis))}</h2>${bodies[axis](c).slice(0, 2).reverse().join("")}`) };
}

/* A question goes in steps, and a right press opens the next one: first the words of the statement that say the answer, then the answer. The page decides what is right,
   the reader never grades himself. Every press is a hit or a miss. The share of hits says whether the thing is still known, the time says how soon to ask again. */
const PASS = 65, WRONG = 2;                                      // per cent of hits that is enough; a wrong answer costs more than a wrong word
const mixUp = (list, seed) => list.map((v, i) => [[...`${seed}/${i}/${typeof v === "string" ? v : v.v}`].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261) % 9973, v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
// The right one and three more. They change from day to day, so the place of the answer cannot be learned.
const amongFour = (right, others, seed) => mixUp([right, ...mixUp(others, seed).slice(0, 3)], seed + "!");
const AXES = ["pattern", "struct", "loops", "cond", "sub", "cache"];

const rightOf = (n, axis) => ({ pattern: () => byLc[n].main, time: () => speedOf(byLc[n].text).row, struct: () => A.facts[n].struct[0], loops: () => A.facts[n].loops.join(), sub: () => A.facts[n].sub, cache: () => A.facts[n].cache })[axis]();
// What an axis can be answered with. An axis without kinds of its own takes the answers of other problems.
function optionsOf(c, axis, seed) {
  const { n } = c, own = ["pattern", "struct", "sub", "cache"].includes(axis) || (axis === "loops" && A.facts[n].loops) || (axis === "time" && speedOf(c.text));
  if (!own) { const said = (m) => asIf(m, () => valueOf(subject(), axis)), right = said(n); return [right, amongFour(right, [...new Set(ALL.map(said))].filter((v) => v !== right), seed).map((v) => ({ v, label: v }))]; }
  const right = rightOf(n, axis);
  if (axis === "pattern") {
    const kin = (p) => (c.e && serves[p] === c.e) || p === c.e || byLc[n].also.includes(p) || p === right;
    const rest = [...new Set([...Object.keys(c.res.found).flatMap((k) => M[k].for), ...c.res.order])].filter((p) => !kin(p)).slice(0, 3);
    return [right, mixUp([right, ...rest], seed).map((p) => ({ v: p, label: pname(p), sub: X.patterns[p].check, pic: p }))];
  }
  if (axis === "time") return [right, Object.keys(A.time).map((v) => ({ v, label: AX().speeds[v].name }))];
  if (axis === "struct") return [right, amongFour(right, A.struct.filter((v) => !A.facts[n].struct.includes(v)), seed).map((v) => ({ v, label: AX().structs[v].name, pic: "struct-" + v }))];
  if (axis === "loops") {
    const keys = [...new Set(ALL.filter((m) => A.facts[m].loops).map((m) => rightOf(m, "loops")))].sort(), at = Math.min(Math.max(0, keys.indexOf(right) - 1 - (n % 2)), keys.length - 4);
    return [right, keys.slice(at, at + 4).map((v) => ({ v, label: loopsName(v) }))];
  }
  return [right, amongFour(right, Object.keys(A[axis]).filter((v) => v !== right), seed).map((v) => ({ v, label: AX()[SORTS[axis]][v].name }))];
}

/* the steps of a question: { kind: words | pick | gap | order, title, … } */
const strong = (marks) => marks.filter((m) => m.cls !== "dim");
// Words that speak of another axis are no mistake: they are just not about this one.
function wordStep(c, axis, knob, about = "") {
  const marks = strong(marksOf(c, axis, knob)), near = AXES.flatMap((x) => strong(marksOf(c, x)));
  return marks.length ? [{ kind: "words", title: about, marks, near, need: Math.min(2, marks.length), points: 1 }] : [];
}
const aboutAxis = (n, axis, seed) => asIf(n, () => { const c = subject(), [right, options] = optionsOf(c, axis, seed); return [...wordStep(c, axis), { kind: "pick", title: AX()[axis].ask, right, options, points: 1 }]; });
const aboutKnob = (n, knob) => asIf(n, () => {
  const c = subject(), options = Object.keys(D.engines[c.e].knobs[knob]).map((v) => ({ v, label: kvalue(c.e, knob, v, namesIn(n)) }));
  return [...wordStep(c, "cond", knob, kname(c.e, knob)), { kind: "pick", title: kname(c.e, knob), right: c.r.knobs[knob], options, points: 1 }];
});
// Lines taken out of the code. The wrong ones differ in one sign or name, and a run has shown that each breaks the solution.
function gapsOf(n, fits, most, seed) {
  const lines = shownCode(n), twins = D.blanks[U.prog][n], home = D.recipes[n]?.engine ?? n;
  const weigh = (line) => 4 * byHeart(home, line) + 4 * byHeart(n, line) + 2 * /\b(?:if|while|for|elif|max|min)\b/.test(line);
  const at = Object.keys(twins).map(Number).filter((i) => fits(lines[i - 1], i - 1)).sort((a, b) => weigh(lines[b - 1]) - weigh(lines[a - 1]) || a - b).slice(0, most).sort((a, b) => a - b);
  return at.map((i) => { const right = lines[i - 1].trim(); return { kind: "gap", title: txt("check.gap"), n, at: i, right, options: mixUp([right, ...twins[i]], seed + i).map((v) => ({ v, code: v })), points: 1 }; });
}
const sharedLines = (n) => { const r = D.recipes[n]; return asIf(n, () => codeOf(r)).map(([, , all]) => owners(r, all)[0] === "shared"); };
const isTest = (line) => /^\s*(?:\} )?(?:if|elif|else if|while|for)\b/.test(line);
function codeGaps(n, fits, seed) { const some = gapsOf(n, fits, 3, seed); return some.length ? some : gapsOf(n, () => true, 3, seed); }
const textPick = (title, right, all, text, seed) => [{ kind: "pick", title, right, options: amongFour(right, all.filter((x) => x !== right), seed).map((v) => ({ v, label: text(v), long: true })), points: 1 }];

// A question about how to tell something "in any problem" is asked on a problem where the reader has learned it. 0 when there is none yet.
function learnedFor(axis) {
  const fits = D.path.filter((n) => (!STEPS.includes(axis) || walkSteps(n).includes(axis)) && (axis !== "cond" || (D.recipes[n] && asksOf(n).length))), list = fits.filter((n) => knows(knownNow()[`${n}-${axis}`]));
  return list.length ? list[today() % list.length] : 0;
}
// { n: the problem with its statement, name, ask, steps }
function questionFor(id) {
  const cut = id.indexOf("-"), kind = id.slice(0, cut), name = id.slice(cut + 1), face = faceOf(id), seed = id + today();
  const about = { name: face.name, ask: face.ask, pic: face.pic, back: face.back };
  const knobs = (n, list) => (list.length ? list.flatMap((k) => aboutKnob(n, k)) : codeGaps(n, isTest, seed));
  if (kind === "p") {
    const own = X.patterns[name].how, rest = Object.keys(P).filter((p) => p !== name && serves[p] !== serves[name]).map((p) => X.patterns[p].how.at(today() % 3));
    return { ...about, steps: [{ kind: "order", title: txt("check.order", { n: own.length }), right: own, options: mixUp([...own, ...mixUp(rest, seed).slice(0, 3)], seed), points: own.length }] };
  }
  if (kind === "m") return { ...about, steps: textPick(face.ask, name, Object.keys(D.moves), (v) => X.moves[v].idea, seed) };
  if (kind === "term") return { ...about, steps: textPick(face.ask, name, Object.keys(D.terms).filter((t) => D.terms[t].step === D.terms[name].step), (v) => X.terms[v].what, seed) };
  if (kind === "talk") {
    // One question of the interview a day, the answers of the same question in other problems stand next to it
    const n = +name, asks = talkOf(n).filter(([k]) => k !== "edge"), [k, q, right] = asks[today() % asks.length], answer = (m) => talkOf(m).find(([x]) => x === k)?.[2];
    const seen = new Set([right]), others = D.path.filter((m) => m !== n && answer(m) && !seen.has(answer(m)) && seen.add(answer(m))), far = others.filter((m) => byLc[m].main !== byLc[n].main);
    return { ...about, ask: q, n, steps: textPick(q, n, [n, ...(far.length > 2 ? far : others)], (v) => (v === n ? right : answer(v)), seed) };
  }
  if (kind === "concept") return { ...about, steps: textPick(face.ask, name, Object.keys(D.concepts), (v) => X.concepts[v].idea, seed) };
  if (kind === "struct") return { ...about, steps: textPick(face.ask, name, Object.keys(AX().structs), (v) => AX().structs[v].when, seed) };
  if (kind === "syntax") {
    const kit = kitWith(name), all = Object.keys(kit), near = all.filter((x) => x !== name && kit[x].group === kit[name].group), far = all.filter((x) => x !== name && !near.includes(x));
    return { ...about, lead: X.syntax.pieces[name].what, steps: [{ kind: "pick", title: face.ask, right: name, options: amongFour(name, near.length > 2 ? near : [...near, ...mixUp(far, seed).slice(0, 3 - near.length)], seed).map((v) => ({ v, code: kit[v].code.trim() })), points: 1 }] };
  }
  if (kind === "how") { const n = learnedFor(name); if (!n) return { ...about, steps: textPick(face.ask, name, Object.keys(AX()).filter((x) => AX()[x].how && x !== "swap"), (v) => AX()[v].how, seed) }; return { name: `${n}. ${byLc[n].title}`, ask: AX()[name].ask, back: face.back, n, steps: name === "cond" ? aboutKnob(n, asksOf(n)[today() % asksOf(n).length]) : aboutAxis(n, name, seed) }; }
  if (kind === "frame") { const family = D.path.filter((x) => D.recipes[x]?.engine === name), n = family.find((x) => knows(knownNow()[x + "-code"])) ?? family[0], grey = sharedLines(n); return { ...about, steps: codeGaps(n, (_, i) => grey[i], seed) }; }
  const { lc: n, axis, knob } = spotOf(id), grey = D.recipes[n] ? sharedLines(n) : [];
  if (axis === "cond") return { ...about, n, steps: knobs(n, knob ? [knob] : D.recipes[n] ? asksOf(n) : []) };
  if (axis === "code") return { ...about, n, steps: codeGaps(n, (_, i) => !grey[i], seed) };
  if (axis === "swap") return { ...about, n, steps: swapsOf(n).map((s) => ({ kind: "pick", title: s.edits.map(([a, b]) => `${a} → ${b}`).join("; "), right: bends(s) ? "one.turned" : "one.broken", options: ["one.turned", "one.broken"].map((v) => ({ v, label: txt(v) })), points: 1, why: X.swaps[s.id] })) };
  return { ...about, n, steps: aboutAxis(n, axis, seed) };
}

/* the time: it runs only while the page is seen */
const norm = (q) => 4 + (q.n ? byLc[q.n].text.length / 25 : 0) + q.steps.reduce((all, s) => all + (s.kind === "words" ? 5 : s.kind === "order" ? 5 * s.points : s.kind === "gap" ? 9 : 4 + s.options.reduce((sum, o) => sum + (o.sub ?? o.label ?? o.code).length, 0) / 25), 0);      // seconds for somebody who knows
const paceOf = (q, seconds) => (seconds <= norm(q) ? "fast" : seconds <= 3 * norm(q) ? "even" : "slow");
let ticking = null;
function tick() {
  ticking ??= setInterval(() => {
    if (!Q.q || Q.over || !$("v-check").classList.contains("on")) { clearInterval(ticking); ticking = null; return; }
    if (document.hidden) return;
    Q.time++;
    if ($("k-time")) $("k-time").textContent = clock(Q.time);
  }, 1000);
}
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const Q = { p: "", list: [], i: 0, exam: false, done: [], q: null, step: 0, hits: 0, misses: 0, time: 0, over: null, found: [], wrong: [], other: [], asked: [], skipped: 0 };      // the check that is going on. asked = since the page was opened
const groupOf = (id) => id.slice(0, id.indexOf("-"));             // the number of a problem, or the kind of a thing
const knownIn = (n) => Object.keys(knownNow()).filter((id) => knows(knownNow()[id]) && exists(id) && (groupOf(id) === String(n) || (!id.startsWith("how-") && walkSteps(n).some((step) => itemsOf(n, step).includes(id)))));
// p = a pattern or the number of a problem. Without it: what is due, and when nothing is, what was not asked for the longest time.
function startCheck(p = "") {
  const known = Object.fromEntries(Object.entries(knownNow()).filter(([id]) => exists(id))), away = !p && longAway(known, store.get("seen", 0), today());
  const own = byLc[p] ? knownIn(+p) : [], mine = p && Object.fromEntries(Object.entries(known).filter(([id]) => own.includes(id) || id === "p-" + p || ownOf(p).includes(+groupOf(id))));
  const list = p ? mixed(oldest(mine).slice(0, SIZE), groupOf) : away ? exam(known, groupOf, today()) : sitting(known, groupOf, today(), Q.asked);
  Object.assign(Q, { p, list, i: 0, exam: away, done: [], skipped: 0 });
  openQuestion();
}
function openQuestion() {
  Object.assign(Q, { words: U.lang + U.prog, q: Q.list[Q.i] ? questionFor(Q.list[Q.i]) : null, step: 0, hits: 0, misses: 0, time: 0, over: null, found: [], wrong: [], other: [] });
  tick();
}
function drawCheck() {
  if (Q.q && !Q.over && Q.words !== U.lang + U.prog) openQuestion();         // another language of the page or of the code: the same question again
  if (Q.q && !Q.over) tick();
  const known = knownNow(), all = oldest(known).filter(exists), due = all.filter((id) => known[id].due <= today());
  $("k-title").textContent = Q.exam ? txt("check.exam") : Q.p ? `${txt("check.title")}: ${P[Q.p] ? pname(Q.p) : byLc[Q.p].title}` : txt("check.title");
  $("k-now").innerHTML = Q.q ? questionView() : Q.done.length || Q.skipped ? scoreOf(due.length) : `<p>${esc(txt("check.none"))}</p><p class="tools"><a class="btn main" href="#learn">${esc(txt("learn.title"))}</a></p>`;
  $("k-all").hidden = !all.length || !!Q.q;
  $("k-list").innerHTML = Q.q ? "" : all.map((x) => { const f = faceOf(x); return `<li><a href="#${x}"><b>${esc(f.name)}</b><span class="small soft">${esc(f.ask)}</span></a><span class="small soft">${esc(inDays(known[x].due - today()))}</span></li>`; }).join("");
}
const share = () => Math.round((100 * Q.hits) / Math.max(1, Q.hits + Q.misses));

// The statement: on the step of the words every word can be pressed, after it the words that say the answer stay marked.
function statement(q) {
  const at = q.steps.findLastIndex((s, i) => i <= Q.step && s.kind === "words"), step = q.steps[at], text = byLc[q.n].text;
  if (!step || at < Q.step || Q.over) return `<p class="sheet">${marked(text, step?.marks ?? [])}</p>`;
  let out = "", from = 0;
  for (const { index: a, 0: word } of text.matchAll(/\S+/g)) {
    const b = a + word.length, i = step.marks.findIndex((m) => overlap(m, { a, b })), hit = Q.found.includes(i);
    out += esc(text.slice(from, a)) + (hit ? `<mark class="w">${esc(word)}</mark>` : `<button class="word${Q.wrong.includes(a) ? " miss" : Q.other.includes(a) ? " other" : ""}" data-word="${a}">${esc(word)}</button>`);
    from = b;
  }
  return `<p class="sheet words">${out}</p>`;
}
// The code with its gaps. A gap that is answered shows its line.
function codeWithGaps(q) {
  const gaps = q.steps.filter((s) => s.kind === "gap"), now = q.steps[Q.step];
  if (!gaps.length || (now && now.kind !== "gap")) return "";
  return `<pre class="lines gaps">${shownCode(gaps[0].n).map((line, i) => {
    const gap = gaps.find((g) => g.at === i + 1), open = gap && !Q.over && q.steps.indexOf(gap) >= Q.step, pad = line.match(/^\s*/)[0];
    return `<span class="ln${gap ? (open ? (gap === now ? " hole now" : " hole") : " filled") : ""}">${open ? `${pad}<b>?</b>` : esc(line)}\n</span>`;
  }).join("")}</pre>`;
}
function stepView(step) {
  const miss = (v) => (Q.wrong.includes(v) ? " miss" : "");
  if (step.kind === "words") return `${step.title && step.title !== Q.q.ask ? `<h3>${esc(step.title)}</h3>` : ""}<p><b>${esc(txt("check.words"))}</b></p><p class="small soft">${esc(txt("check.left", { n: step.need - Q.found.length }))}</p>`;
  if (step.kind === "order") return `<h3>${esc(step.title)}</h3>${Q.found.length ? `<ol class="steps-how">${Q.found.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>` : ""}<div class="options">${step.options.map((o, i) => (Q.found.includes(o) ? "" : `<button class="btn${Q.wrong.includes(i) ? (step.right.includes(o) ? " later" : " miss") : ""}" data-pick="${i}"><span>${esc(o)}${Q.wrong.includes(i) && step.right.includes(o) ? `<span class="small">${esc(txt("check.notyet"))}</span>` : ""}</span></button>`)).join("")}</div>`;
  return `${step.title === Q.q.ask ? "" : `<h3>${esc(step.title)}</h3>`}<div class="options">${step.options.map((o, i) => `<button class="btn${miss(i)}" data-pick="${i}"${Q.wrong.includes(i) ? " disabled" : ""}>${o.pic ? `<img src="${src(o.pic)}" alt="">` : ""}<span>${o.code ? `<code>${esc(o.code)}</code>` : o.long ? esc(o.label) : `<b>${esc(o.label)}</b>`}${o.sub ? `<span class="small">${esc(o.sub)}</span>` : ""}</span></button>`).join("")}</div>`;
}
// What has been answered already, in a line each.
const pastView = (q) => q.steps.slice(0, Q.step).filter((s) => s.kind === "pick").map((s) => { const o = s.options.find((x) => x.v === s.right); return `<p class="past">✓ ${s.title === q.ask ? "" : `<span class="soft">${esc(s.title)}:</span> `}${o.code ? `<code>${esc(o.code)}</code>` : `<b>${esc(o.label)}</b>`}${s.why ? `. ${esc(s.why)}` : ""}</p>`; }).join("");
function questionView() {
  const q = Q.q, id = Q.list[Q.i], at = txt("check.at", { n: Q.i + 1, all: Q.list.length }), row = knownNow()[id];
  const words = !Q.over && q.steps[Q.step].kind === "words", step = Q.over ? "" : `<div id="k-step" tabindex="-1">${stepView(q.steps[Q.step])}</div>`;                  // what to look for stands above the statement
  const end = Q.over && `<div class="note" role="status"><p><b>${esc(Q.over.good ? txt("check.good", { share: share(), time: clock(Q.time) }) : txt("check.lost", { share: share(), need: PASS }))}</b></p>${Q.over.good ? `<p>${esc(`${Q.over.ahead ? txt("check.ahead") : { fast: txt("check.fast"), even: txt("check.even"), slow: txt("check.slow") }[Q.over.pace]} ${txt("check.next", { when: inDays(row.due - today()) })}`)}</p>` : `${q.steps[0].kind === "gap" ? "" : `<div class="back">${q.back()}</div>`}`}</div><p class="tools"><button class="btn main" data-next>${esc(txt("learn.further"))}</button></p>`;
  return `${dashes(Q.list.length, Q.i, at)}<p class="small soft counts"><span>${esc(at)}</span><span>${Q.hits + Q.misses ? esc(txt("check.share", { n: share() })) : ""}</span><span id="k-time">${clock(Q.time)}</span></p><article class="card"><p class="small soft">${esc(q.name)}</p><h2>${esc(q.ask)}</h2>${q.lead ? `<p>${esc(q.lead)}</p>` : ""}${q.pic ? `<img class="cardpic" src="${src(q.pic)}" alt="">` : ""}${words ? pastView(q) + step : ""}${q.n ? statement(q) : ""}${words ? "" : pastView(q) + codeWithGaps(q) + (end || step)}</article>${Q.over ? "" : `<p class="tools"><button class="btn flat" data-skip>${esc(txt("check.skip"))}</button></p>`}`;
}
function scoreOf(left) {
  const good = Q.done.filter(([, ok]) => ok).length, lost = Q.done.filter(([, ok]) => !ok).map(([id]) => id), pct = Math.round((100 * good) / Math.max(1, Q.done.length));
  const back = FROM_RR && Q.done.length ? `<p class="tools"><a class="btn main" href="routinerun://value?key=score&value=${pct}">${esc(txt("rr.score", { n: pct }))}</a></p><p class="small soft">${esc(txt("rr.newer"))} <a href="${D.routine.beta}" target="_blank" rel="noopener">TestFlight</a></p>` : "";
  return `<h2>${esc(Q.done.length ? txt("check.score", { n: good, all: Q.done.length }) : txt("check.skipped", { n: Q.skipped }))}</h2>${back}${Q.skipped ? `<p>${esc(`${Q.done.length ? txt("check.skipped", { n: Q.skipped }) + ". " : ""}${txt("check.later")}`)}</p>` : ""}${!Q.done.length ? "" : lost.length ? `<p>${esc(txt("check.back"))}</p><ul class="lost">${lost.map((id) => { const f = faceOf(id); return `<li><a href="#${homeOf(id) || id}">${esc(f.name)}</a> <span class="small soft">${esc(f.ask)}</span></li>`; }).join("")}</ul>` : `<p>${esc(txt("check.clean"))}</p>`}${Q.exam ? `<p class="small soft">${esc(txt("check.spread"))}</p>` : ""}
    <p class="tools"><a class="btn main" href="#learn">${esc(txt("learn.title"))}</a>${oldest(knownNow()).some(exists) ? `<button class="btn" data-more>${esc(left ? txt("check.more", { n: left }) : txt("check.again"))}</button>` : ""}</p>`;
}

/* a press */
function pressWord(step, a) {
  const b = a + byLc[Q.q.n].text.slice(a).match(/^\S+/)[0].length, i = step.marks.findIndex((m) => overlap(m, { a, b }));
  if (i >= 0) { if (!Q.found.includes(i)) { Q.found.push(i); Q.hits++; } return Q.found.length >= step.need; }
  if (step.near.some((m) => overlap(m, { a, b }))) { if (!Q.other.includes(a)) Q.other.push(a); } else if (!Q.wrong.includes(a)) { Q.wrong.push(a); Q.misses++; }
  return false;
}
function pressOption(step, i) {
  if (Q.wrong.includes(i) && step.kind !== "order") return false;
  if (step.kind === "order") {
    if (step.options[i] !== step.right[Q.found.length]) { Q.misses++; Q.wrong = [i]; return false; }
    Q.found.push(step.options[i]); Q.hits++; Q.wrong = [];
    return Q.found.length === step.right.length;
  }
  if (step.options[i].v === step.right) { Q.hits++; return true; }
  Q.wrong.push(i); Q.misses += WRONG;
  return false;
}
function press(done) {
  if (!done) return;
  Object.assign(Q, { step: Q.step + 1, found: [], wrong: [], other: [] });
  if (Q.step < Q.q.steps.length) return;
  const id = Q.list[Q.i], good = share() >= PASS, pace = paceOf(Q.q, Q.time), ahead = knownNow()[id]?.due > today();
  keepKnown({ ...knownNow(), [id]: recall(knownNow()[id], good, today(), pace) }, !Q.exam);
  Q.done.push([id, good]); Q.asked.push(id);
  Q.over = { good, pace, ahead };
}
function nextQuestion() {
  Q.i++;
  if (Q.exam && Q.i === Q.list.length) keepKnown(spread(knownNow(), Q.done.filter(([, ok]) => !ok).map(([id]) => groupOf(id)), groupOf, today()));
  openQuestion();
}
$("k-now").addEventListener("click", (e) => {
  const on = (name) => e.target.closest(`[data-${name}]`), step = Q.q?.steps[Q.step], was = Q.step;
  if (on("more")) startCheck();
  else if (on("next")) nextQuestion();
  else if (on("skip")) { Q.skipped++; Q.asked.push(Q.list[Q.i]); nextQuestion(); }                // neither known nor forgotten: the record stays as it was
  else if (on("word")) press(pressWord(step, +on("word").dataset.word));
  else if (on("pick")) press(pressOption(step, +on("pick").dataset.pick));
  else return;
  const same = on("word") ? `[data-word="${on("word").dataset.word}"]` : on("pick") && Q.step === was ? `[data-pick="${on("pick").dataset.pick}"]` : "", moved = (on("word") || on("pick")) && (Q.step !== was || Q.over);
  drawCheck();
  if (!on("word") && !on("pick")) scrollTo(0, 0);
  const next = moved ? $("k-now").querySelector("#k-step, [role=status]") : null;
  if (next) next.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  ((same && $("k-now").querySelector(same)) || $("k-now").querySelector("[data-next]") || $("k-step"))?.focus({ preventScroll: true });              // not the first option: on a phone it would look like a hint
});
