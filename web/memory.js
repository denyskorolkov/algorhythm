/* Spaced repetition. A problem is kept as {box, due}: box = which gap it is on, due = the day it comes back. Days are whole numbers. */
const REST = [1, 3, 7, 16, 35, 90];                            // days to wait, every good answer moves one to the right
const SIZE = 7;                                                // problems in one check

const dayOf = (date) => Math.floor((date - date.getTimezoneOffset() * 6e4) / 864e5);

// row = what was known before, undefined for a new problem. good = it was recalled, null = it was only shown.
function remember(row, good, today) {
  if (good === false) return { box: 0, due: today + REST[0] };
  if (row && (good === null || row.due > today)) return row;   // shown again, or ahead of its day: nothing is proved, the day stays
  const box = good === null ? 0 : row ? Math.min(row.box + 1, REST.length - 1) : 1;
  return { box, due: today + REST[box] };
}

// What to check today: the problems that are due, no pattern twice in a row if that can be helped. New ones are learned first, they are not asked.
function sitting(path, plan, main, today) {
  const due = path.filter((lc) => plan[lc] && plan[lc].due <= today).sort((a, b) => plan[a].due - plan[b].due || path.indexOf(a) - path.indexOf(b));
  const rest = due.slice(0, SIZE), out = [];
  while (rest.length) {
    const last = main[out[out.length - 1]], most = rest.find((lc) => main[lc] !== last && 2 * rest.filter((x) => main[x] === main[lc]).length > rest.length);   // half of the rest is one pattern: start on it now, or it will stand in a row
    const from = most ? rest.indexOf(most) : rest.findIndex((lc) => main[lc] !== last);
    out.push(...rest.splice(Math.max(0, from), 1));
  }
  return { list: out, due: due.length };
}

// Where to go on in a list of problems: the place where the reader stopped, or else the first problem after it that is not learned yet.
function placeIn(list, plan, place) {
  if (place && list.includes(place.lc) && !plan[place.lc]) return place;
  const at = place ? Math.max(0, list.indexOf(place.lc)) : 0, lc = [...list.slice(at), ...list.slice(0, at)].find((n) => !plan[n]);
  return lc ? { lc, axis: "" } : null;
}

/* A copy of the progress: one text that a person and an assistant can read, with one line of data that the page reads back. */
const COPY = /\{\s*"algorhythm"\s*:/;
const CODE = /^(?:draft\.[\w-]+|tests|edit)\.(\d+)$/;                // where the code and the tests of the reader are kept
const whole = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;

// The data out of any text around it, or null. A copy comes from outside, so only what we know how to read gets in.
function readCopy(text, path, patterns) {
  const from = text.search(COPY);
  let raw = null;
  for (let to = text.lastIndexOf("}"); from >= 0 && to > from && !raw; to = text.lastIndexOf("}", to - 1)) try { raw = JSON.parse(text.slice(from, to + 1)); } catch {}
  if (!raw) return null;
  const rows = (x, fits) => Object.fromEntries(Object.entries(x && typeof x === "object" ? x : {}).filter(([k, v]) => fits(k, v)));
  const t = raw.train || {}, counts = ["right", "total", "streak", "best"].every((k) => whole(t[k], 1e6));
  const plan = rows(raw.plan, (lc, row) => path.includes(+lc) && row && whole(row.box, REST.length - 1) && whole(row.due, 1e5));
  for (const lc in plan) plan[lc] = { box: plan[lc].box, due: plan[lc].due, ...(Array.isArray(plan[lc].miss) ? { miss: plan[lc].miss.filter((x) => typeof x === "string").slice(0, 9) } : {}) };
  return {
    plan,
    train: counts ? { right: t.right, total: t.total, streak: t.streak, best: t.best, done: rows(t.done, (lc, n) => path.includes(+lc) && whole(n, 1e6)),
      mix: rows(t.mix, (pair, n) => pair.split(">").length === 2 && pair.split(">").every((p) => patterns.includes(p)) && whole(n, 1e6)) } : null,
    code: rows(raw.code, (key, text) => CODE.test(key) && path.includes(+key.match(CODE)[1]) && typeof text === "string" && text.length < 1e5),
  };
}

// Nothing is lost: of two answers to a problem the later one stays, and code that is already here is not touched.
function joinCopy(mine, theirs) {
  const day = (row) => row.due - REST[row.box], plan = { ...mine.plan }, code = { ...mine.code };
  let took = 0, kept = 0;
  for (const [lc, row] of Object.entries(theirs.plan)) if (!plan[lc] || day(row) > day(plan[lc])) { plan[lc] = row; took++; }
  for (const [key, text] of Object.entries(theirs.code)) if (!code[key]) { code[key] = text; took++; } else if (code[key] !== text) kept++;
  const train = theirs.train && theirs.train.total > mine.train.total ? theirs.train : mine.train;
  return { plan, code, train, took: took + (train !== mine.train), kept };
}
if (typeof module !== "undefined") module.exports = { remember, sitting, placeIn, dayOf, REST, readCopy, joinCopy };
