// The TypeScript half of algorhythm/blanks.py: which of the changed codes give a wrong answer.
// Every code runs with a time limit, because one changed sign is enough for an endless loop.
const { stripTypeScriptTypes: strip } = require("module"), vm = require("vm");
const { checker, jobs } = JSON.parse(require("fs").readFileSync(0, "utf8"));
process.removeAllListeners("warning");                         // "type stripping is experimental"

function runner() {
  const room = vm.createContext({});
  vm.runInContext(`${checker}; globalThis.check = check;`, room);
  return (js, spec, cases, limit) => {
    room.job = [js, JSON.stringify(spec), JSON.stringify(cases)];
    return JSON.parse(vm.runInContext("JSON.stringify(check((x) => x, job[0], JSON.parse(job[1]), JSON.parse(job[2])))", room, { timeout: limit }));
  };
}

console.log(JSON.stringify(jobs.map(({ spec, source, cases, codes }) => {
  const run = runner();                                        // a room of its own for every problem
  const right = run(strip(source), spec, cases.map((one) => ({ ...one, want: null })), 5000);
  const known = cases.map((one, i) => { if (right.rows[i].error) throw new Error(right.rows[i].error); return { ...one, want: right.rows[i].got }; });
  return codes.map((code) => {
    let js;
    try { js = strip(code); } catch { return false; }          // not a program at all: nobody would pick it
    try {
      const { error, rows } = run(js, spec, known, 400);
      return !error && rows.some((row) => !row.ok);
    } catch { return true; }                                    // endless
  });
})));
