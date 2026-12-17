/* Spaced repetition. A problem is kept as {box, due}: box = which gap it is on, due = the day it comes back. Days are whole numbers.
   box -1 = not passed: it is being learned, or a check was failed on the day `due`. Then steps = which steps of it are done. */
const REST = [1, 3, 7, 16, 35, 90];                            // days to wait, every good answer moves one to the right
const SIZE = 7;                                                // problems in one check

const dayOf = (date) => Math.floor((date - date.getTimezoneOffset() * 6e4) / 864e5);

const passed = (row) => row?.box >= 0;

// row = what was known before, undefined for a new problem. good = it was recalled, null = it was only shown.
function remember(row, good, today) {
  if (good === false) return { box: -1, due: today };            // the progress is taken back, the problem is learned again
  if (row?.box < 0) row = undefined;
  if (row && (good === null || row.due > today)) return row;   // shown again, or ahead of its day: nothing is proved, the day stays
  const box = good === null ? 0 : row ? Math.min(row.box + 1, REST.length - 1) : 1;
  return { box, due: today + REST[box] };
}

// A card the reader put aside. box + 1 = on how many days in a row it was recalled. A miss keeps it here today, until it is recalled.
function recall(row, good, today) {
  if (!good) return { box: -1, due: today };
  if (row.due > today) return row;
  const box = Math.min(row.box + 1, REST.length - 1);
  return { box, due: today + REST[box] };
}

// What to check today: the problems that are due, no pattern twice in a row if that can be helped. New ones are learned first, they are not asked.
function sitting(path, plan, main, today) {
  const due = path.filter((lc) => passed(plan[lc]) && plan[lc].due <= today).sort((a, b) => plan[a].due - plan[b].due || path.indexOf(a) - path.indexOf(b));
  const rest = due.slice(0, SIZE), out = [];
  while (rest.length) {
    const last = main[out[out.length - 1]], most = rest.find((lc) => main[lc] !== last && 2 * rest.filter((x) => main[x] === main[lc]).length > rest.length);   // half of the rest is one pattern: start on it now, or it will stand in a row
    const from = most ? rest.indexOf(most) : rest.findIndex((lc) => main[lc] !== last);
    out.push(...rest.splice(Math.max(0, from), 1));
  }
  return { list: out, due: due.length };
}

// Where to go on in a list of problems, which goes from simple to complex: the first one that is not passed. `but` is the one that is finished right now.
const nextIn = (list, plan, but) => list.find((lc) => !passed(plan[lc]) && lc !== but) ?? null;

/* A copy of the progress: one text that a person and an assistant can read, with one line of data that the page reads back. */
const COPY = /\{\s*"algorhythm"\s*:/;
const CODE = /^(?:draft\.[\w-]+|tests|edit)\.(\d+)$/;                // where the code and the tests of the reader are kept
const CARD = /^(?:[a-z]+|\d+)-[\w-]{1,80}$/;                       // the address of a thing to memorize
const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;

// The data out of any text around it, or null. A copy comes from outside, so only what we know how to read gets in.
function readCopy(text, path, patterns) {
  const from = text.search(COPY);
  let raw = null;
  for (let to = text.lastIndexOf("}"); from >= 0 && to > from && !raw; to = text.lastIndexOf("}", to - 1)) try { raw = JSON.parse(text.slice(from, to + 1)); } catch {}
  if (!raw) return null;
  const rows = (x, fits) => Object.fromEntries(Object.entries(x && typeof x === "object" ? x : {}).filter(([k, v]) => fits(k, v)));
  const fits = (row) => !!row && (row.box === -1 || whole(row.box, REST.length - 1)) && whole(row.due, 1e5);
  const t = raw.train || {}, counts = ["right", "total", "streak", "best"].every((k) => whole(t[k], 1e6));
  const plan = rows(raw.plan, (lc, row) => path.includes(+lc) && fits(row));
  const names = (row, key) => (Array.isArray(row[key]) ? { [key]: row[key].filter((x) => typeof x === "string" && /^[a-z]+$/.test(x)).slice(0, 9) } : {});
  for (const lc in plan) plan[lc] = { box: plan[lc].box, due: plan[lc].due, ...names(plan[lc], "miss"), ...names(plan[lc], "steps") };
  const cards = rows(raw.cards, (id, row) => CARD.test(id) && fits(row));
  for (const id in cards) cards[id] = { box: cards[id].box, due: cards[id].due };
  return {
    plan, cards,
    train: counts ? { right: t.right, total: t.total, streak: t.streak, best: t.best, done: rows(t.done, (lc, n) => path.includes(+lc) && whole(n, 1e6)),
      mix: rows(t.mix, (pair, n) => pair.split(">").length === 2 && pair.split(">").every((p) => patterns.includes(p)) && whole(n, 1e6)) } : null,
    code: rows(raw.code, (key, text) => CODE.test(key) && path.includes(+key.match(CODE)[1]) && typeof text === "string" && text.length < 1e5),
  };
}

// Nothing is lost: of two answers to a problem the later one stays, and code that is already here is not touched.
function joinCopy(mine, theirs) {
  const day = (row) => row.due - (REST[row.box] ?? 0), plan = { ...mine.plan }, cards = { ...mine.cards }, code = { ...mine.code };
  let took = 0, kept = 0;
  for (const [own, other] of [[plan, theirs.plan], [cards, theirs.cards]]) for (const [id, row] of Object.entries(other)) if (!own[id] || day(row) > day(own[id])) { own[id] = row; took++; }
  for (const [key, text] of Object.entries(theirs.code)) if (!code[key]) { code[key] = text; took++; } else if (code[key] !== text) kept++;
  const train = theirs.train && theirs.train.total > mine.train.total ? theirs.train : mine.train;
  return { plan, cards, code, train, took: took + (train !== mine.train), kept };
}
if (typeof module !== "undefined") module.exports = { remember, recall, sitting, nextIn, passed, dayOf, REST, readCopy, joinCopy };
