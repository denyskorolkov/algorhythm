/* Spaced repetition. A problem is kept as {box, due}: box = which gap it is on, due = the day it comes back. Days are whole numbers. */
const REST = [1, 3, 7, 16, 35, 90];                            // days to wait, every good answer moves one to the right
const SIZE = 7, FRESH = 3;                                     // problems in one sitting, and how many of them may be new

const dayOf = (date) => Math.floor((date - date.getTimezoneOffset() * 6e4) / 864e5);

// row = what was known before, undefined for a new problem. good = it was recalled, null = it was only shown.
function remember(row, good, today) {
  if (good === false) return { box: 0, due: today + REST[0] };
  if (row && (good === null || row.due > today)) return row;   // shown again, or ahead of its day: nothing is proved, the day stays
  const box = good === null ? 0 : row ? Math.min(row.box + 1, REST.length - 1) : 1;
  return { box, due: today + REST[box] };
}

// What to do today: what is due first, new problems in the order of the path, the two kinds in turn, no pattern twice in a row if that can be helped.
function sitting(path, plan, main, today) {
  const due = path.filter((lc) => plan[lc] && plan[lc].due <= today).sort((a, b) => plan[a].due - plan[b].due || path.indexOf(a) - path.indexOf(b));
  const fresh = path.filter((lc) => !plan[lc]).slice(0, Math.min(FRESH, Math.max(0, SIZE - due.length))), old = due.slice(0, SIZE), out = [];
  let queue = [old, fresh];
  while (old.length || fresh.length) {
    const last = out.length ? main[out[out.length - 1]] : "", rest = [...old, ...fresh].map((lc) => main[lc]);
    const most = rest.find((p) => p !== last && 2 * rest.filter((x) => x === p).length > rest.length);     // half of the rest is one pattern: start on it now, or it will stand in a row
    const fits = (lc) => (most ? main[lc] === most : main[lc] !== last), from = queue.find((q) => q.some(fits)) || queue.find((q) => q.length);
    out.push(...from.splice(Math.max(0, from.findIndex(fits)), 1));
    queue = from === old ? [fresh, old] : [old, fresh];
  }
  return { list: out, due: due.length, fresh: out.filter((lc) => !plan[lc]).length };
}

/* A copy of the progress: one text that a person and an assistant can read, with one line of data that the page reads back. */
const COPY = /\{\s*"algorhythm"\s*:/;
const CODE = /^(?:draft\.[\w-]+|tests)\.(\d+)$/;                // where the code and the tests of the reader are kept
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
if (typeof module !== "undefined") module.exports = { remember, sitting, dayOf, REST, readCopy, joinCopy };
