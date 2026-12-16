// Same three moves as algorhythm/knobs.py: read the knobs, glue the code, find the neighbours.
// tests/test_knobs.py checks that both give equal answers.
function tune(text, engine) {
  const knobs = engine.knobs, order = Object.keys(knobs), out = {};
  for (const knob of order) for (const [value, rule] of Object.entries(knobs[knob])) {   // 1. phrases turn knobs
    const at = rule.re ? [...text.matchAll(new RegExp(rule.re, "gi"))].map((m) => [m.index, m.index + m[0].length]) : [];
    if (at.length) { out[knob] = { value, how: "phrase", at }; break; }
  }
  for (const knob of order.slice().reverse())                    // 2. some values cannot live without others
    for (const [other, value] of Object.entries((out[knob] && knobs[knob][out[knob].value].needs) || {}))
      if (out[other]?.value !== value) out[other] = { value, how: "needs", by: knob };
  for (const knob of order) {                                    // 3. the rest stay as usual, if there is a usual
    const usual = Object.keys(knobs[knob]).find((value) => knobs[knob][value].usual);
    if (!out[knob] && usual) out[knob] = { value: usual, how: "usual" };
  }
  return Object.fromEntries(order.filter((knob) => out[knob]).map((knob) => [knob, out[knob]]));
}

// [[line, knob it came from, or null for the shared code], …]
function assemble(parts, chosen, names) {
  const part = (path, owner) => {
    if (typeof parts[path] === "string") return [parts[path], null];        // body, visit: the shared code in pieces
    if (!path.includes(".")) return [names[path], owner];
    const [knob, name] = path.split(".");
    return [parts[knob][chosen[knob] || "blank"][name] || "", knob];
  };
  const lines = (text, owner, every) => text.replace(/^\n+|\n+$/g, "").split("\n").flatMap((line) => {
    const alone = line.match(/^(\s*)<<([\w.-]+)>>$/);
    if (alone) {
      const [inner, who] = part(alone[2], owner);
      return inner ? lines(inner, who, who ? [who] : []).map(([more, ...knobs]) => [more && alone[1] + more, ...knobs]) : [];
    }
    let mine = owner, all = every;
    for (let slot; (slot = line.match(/<<([\w.-]+)>>/));) {
      const [inner, who] = part(slot[1], mine);
      if (inner) {                                                 // an empty part writes nothing
        mine = who;
        if (who && !all.includes(who)) all = [...all, who];
      }
      line = line.slice(0, slot.index) + inner + line.slice(slot.index + slot[0].length);
    }
    return [[line, mine, all]];
  });
  const out = lines(parts.code, null, []);
  return out.filter(([line], i) => line || (i && out[i - 1][0]));  // a function that is not there leaves no gap
}

// A call the way the code language writes it: kb/tests.toml says two_sum and int[], TypeScript says twoSum and number[].
const camel = (name) => name.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const spell = (name, kit) => (kit.names === "camel" ? camel(name) : name);
const typed = (kind, kit) => (kind || "nothing").replace(/^\w+/, (w) => kit.types?.[w] ?? w);
const written = (name, args, gives, kit) => ({
  name: spell(name, kit), gives: typed(gives, kit),
  args: args.map((a) => { const [arg, kind] = a.split(": "); return kit.stub.arg.replace("{name}", spell(arg, kit)).replace("{type}", typed(kind, kit)); }).join(", "),
});
const namesFor = (engine, recipe, spec, kit) =>
  ({ ...engine.names, ...recipe.names, ...written(spec.name, spec.args, spec.gives === "first" ? "" : spec.gives, kit) });

// [[lc, knobs that differ], …], the closest first. A knob that is not turned yet differs from everything.
const neighbours = (engine, chosen, recipes, me) => Object.entries(recipes).filter(([lc]) => lc !== String(me))
  .map(([lc, r]) => [lc, Object.keys(engine.knobs).filter((k) => chosen[k] !== r.knobs[k])])
  .sort((a, b) => a[1].length - b[1].length || a[0] - b[0]);
if (typeof module !== "undefined") module.exports = { tune, assemble, namesFor, neighbours, written };
