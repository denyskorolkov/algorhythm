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
if (typeof module !== "undefined") module.exports = { remember, sitting, dayOf, REST };
