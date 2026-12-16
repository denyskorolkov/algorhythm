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
    if (path === "body") return [parts.body, null];
    if (!path.includes(".")) return [names[path], owner];
    const [knob, name] = path.split(".");
    return [parts[knob][chosen[knob] || "blank"][name] || "", knob];
  };
  const lines = (text, owner) => text.replace(/^\n+|\n+$/g, "").split("\n").flatMap((line) => {
    const alone = line.match(/^(\s*)<<([\w.-]+)>>$/);
    if (alone) {
      const [inner, who] = part(alone[2], owner);
      return inner ? lines(inner, who).map(([more, knob]) => [more && alone[1] + more, knob]) : [];
    }
    let mine = owner;
    for (let slot; (slot = line.match(/<<([\w.-]+)>>/));) {
      const [inner, who] = part(slot[1], mine);
      mine = who;
      line = line.slice(0, slot.index) + inner + line.slice(slot.index + slot[0].length);
    }
    return [[line, mine]];
  });
  const out = lines(parts.code, null);
  return out.slice(out.findIndex(([line]) => line));              // no function above the code: no gap either
}

// The same recipe as one loop and the functions it calls: [[line, knob, is it the loop], …]
function functions(parts, chosen, names) {
  const write = (text) => assemble({ ...parts, code: text }, chosen, names).map(([line]) => line), calls = Object.keys(parts.calls);
  const body = Object.fromEntries(calls.map((name) => [name, parts[parts.calls[name]][chosen[parts.calls[name]]][name]]));
  const owner = (name) => (body[name] ? parts.calls[name] : "idle");
  const out = parts.loop.replace(/^\n+|\n+$/g, "").split("\n").map((line) => {
    const called = calls.find((name) => new RegExp(`\\b${name}\\(`).test(line));
    return [line, called ? owner(called) : null, true];
  });
  out.push(["", null, false]);
  for (const [line, knob] of assemble(parts, chosen, { ...names, functions: "@" })) {
    if (line.trim() !== "@") { out.push([line, knob, false]); continue; }
    calls.forEach((name, i) => {
      const inner = write(body[name] || parts.idle[name]).map((more) => parts.indent + more);
      const block = [...(i ? [""] : []), write(parts.head[name])[0], ...inner, ...(parts.tail ? [parts.tail] : [])];
      for (const more of block) out.push([more && line.slice(0, -1) + more, more ? owner(name) : null, false]);
    });
  }
  return out;
}

// A call the way the code language writes it: kb/tests.toml says two_sum and int[], TypeScript says twoSum and number[].
const camel = (name) => name.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const spell = (name, kit) => (kit.names === "camel" ? camel(name) : name);
const typed = (kind, kit) => (kind || "nothing").replace(/^\w+/, (w) => kit.types?.[w] ?? w);
const written = (name, args, gives, kit) => ({
  name: spell(name, kit), gives: typed(gives, kit),
  args: args.map((a) => { const [arg, kind] = a.split(": "); return kit.stub.arg.replace("{name}", spell(arg, kit)).replace("{type}", typed(kind, kit)); }).join(", "),
});
function namesFor(engine, recipe, spec, kit) {
  const names = { ...engine.names, ...recipe.names }, kind = spec.args.map((a) => a.split(": ")).find(([arg]) => arg === names.items)?.[1] ?? "";
  return { ...names, ...written(spec.name, spec.args, spec.gives === "first" ? "" : spec.gives, kit), item: kit.types?.[kind.replace(/\[\]$/, "")] ?? "" };
}

// [[lc, knobs that differ], …], the closest first. A knob that is not turned yet differs from everything.
const neighbours = (engine, chosen, recipes, me) => Object.entries(recipes).filter(([lc]) => lc !== String(me))
  .map(([lc, r]) => [lc, Object.keys(engine.knobs).filter((k) => chosen[k] !== r.knobs[k])])
  .sort((a, b) => a[1].length - b[1].length || a[0] - b[0]);
if (typeof module !== "undefined") module.exports = { tune, assemble, functions, namesFor, neighbours, written };
