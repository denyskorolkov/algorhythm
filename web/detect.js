// Same three moves as algorhythm/detect.py. tests/test_all.py checks that both give equal answers.
function makeDetector({ markers, anti, votes: table }) {
  const rx = (s) => new RegExp(s, "gi");
  const rules = Object.entries(markers).map(([key, m]) => [key, rx(m.re)]);
  const anti_ = anti.map((a) => [a, rx(a.re)]);
  const spans = (re, text) => [...text.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);

  return function detect(text) {
    const score = { ...table.prior };
    const found = {}, fired = {};
    for (const [key, re] of rules) {                              // 1. markers vote
      const at = spans(re, text);
      if (!at.length) continue;
      found[key] = at;
      for (const [p, v] of Object.entries(table.votes[key] || {})) score[p] += v;
    }
    const suggested = new Set(Object.keys(found).flatMap((k) => Object.keys(table.votes[k] || {})));
    for (const [a, re] of anti_) {                                // 2. antimarkers redirect
      if (!suggested.has(a.from) || (a.need.length && !a.need.some((k) => k in found))) continue;
      const at = spans(re, text);
      if (!at.length) continue;
      fired[a.id] = at;
      if (a.from !== a.to) {
        const [minus, plus] = table.anti[a.id];
        score[a.from] += minus;
        score[a.to] += plus;
      }
    }
    const order = Object.keys(score).sort((a, b) =>               // 3. highest wins, text beats habit
      score[b] - score[a] || table.prior[a] - table.prior[b] || (a < b ? -1 : 1));
    return { order, score, found, fired };
  };
}
if (typeof module !== "undefined") module.exports = { makeDetector };
