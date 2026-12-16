// Run a solution against test cases. The same file works in the tests (Node) and on the page (a worker).
//
// check(strip, source, spec, cases, reference) -> { rows: [{ ok, got, want, error, printed }, …] }, one row per case,
// or { error: text } when the code does not even load.
// strip turns TypeScript into JavaScript and leaves every line where it was. spec and cases come from kb/tests.toml,
// the kinds of values are explained there. The twin of this file is code/python/run.py.

class TreeNode {
  constructor(val = 0, left = null, right = null) { Object.assign(this, { val, left, right }); }
}

class ListNode {
  constructor(val = 0, next = null) { Object.assign(this, { val, next }); }
}

class Node {
  constructor(val = 0, next = null, random = null) { Object.assign(this, { val, next, random }); }
}

// JavaScript has no heap of its own. LeetCode gives this one, from @datastructures-js/priority-queue.
class PriorityQueue {
  #heap = [];
  #before;
  constructor(compare) { this.#before = (i, j) => compare(this.#heap[i], this.#heap[j]) < 0; }
  #swap(i, j) { [this.#heap[i], this.#heap[j]] = [this.#heap[j], this.#heap[i]]; }
  size() { return this.#heap.length; }
  isEmpty() { return !this.#heap.length; }
  front() { return this.#heap[0] ?? null; }
  enqueue(value) {
    let i = this.#heap.push(value) - 1;
    for (let up; i && this.#before(i, up = (i - 1) >> 1); i = up) this.#swap(i, up);
    return this;
  }
  dequeue() {
    if (this.isEmpty()) return null;
    this.#swap(0, this.size() - 1);
    const first = this.#heap.pop();
    for (let i = 0; ;) {
      let least = i;
      for (const child of [2 * i + 1, 2 * i + 2]) if (child < this.size() && this.#before(child, least)) least = child;
      if (least === i) return first;
      this.#swap(i, least);
      i = least;
    }
  }
}

// What a solution may use without importing it.
const GIVEN = { TreeNode, ListNode, Node, PriorityQueue };

const camel = (name) => name.replace(/_(\w)/g, (_, c) => c.toUpperCase());

function chain(nodes) {
  nodes.forEach((node, i) => { node.next = nodes[i + 1] ?? null; });
  return nodes[0] ?? null;
}

// JSON -> what the solution receives.
function build(kind, value) {
  if (kind === "tree") {
    const nodes = value.map((v) => v === null ? null : new TreeNode(v));
    let at = 1;
    for (const node of nodes) if (node) { node.left = nodes[at++] ?? null; node.right = nodes[at++] ?? null; }
    return nodes[0] ?? null;
  }
  if (kind === "list") return chain(value.map((v) => new ListNode(v)));
  if (kind === "cycle") {
    const [values, back] = value, nodes = values.map((v) => new ListNode(v)), head = chain(nodes);
    if (back >= 0) nodes[nodes.length - 1].next = nodes[back];
    return head;
  }
  if (kind === "random") {
    const nodes = value.map(([v]) => new Node(v));
    value.forEach(([, to], i) => { nodes[i].random = to === null ? null : nodes[to]; });
    return chain(nodes);
  }
  return value;
}

function walk(head, limit = 10_000) {
  const nodes = [];
  for (let node = head; node != null; node = node.next) {
    if (nodes.push(node) > limit) throw new RangeError("the returned list never ends");
  }
  return nodes;
}

// Any value -> JSON. Sets and typed arrays become lists, nothing becomes null.
function plain(value) {
  return JSON.parse(JSON.stringify(value, (_, v) => {
    if (typeof v === "number" && !Number.isFinite(v)) throw new RangeError(`${v} is not JSON compliant`);
    if (v instanceof Map) return Object.fromEntries(v);
    return typeof v === "object" && v?.[Symbol.iterator] ? [...v] : v;
  }) ?? "null");
}

// What the solution returned -> JSON.
function show(kind, value, given) {
  if (kind === "list") return plain(walk(value).map((node) => node.val));
  if (kind === "random") {
    const nodes = walk(value), old = new Set(walk(given)), at = new Map(nodes.map((node, i) => [node, i]));
    if (nodes.some((node) => old.has(node))) throw new RangeError("the copy reuses nodes of the original list");
    if (nodes.some((node) => node.random != null && !at.has(node.random))) throw new RangeError("random points outside the copy");
    return plain(nodes.map((node) => [node.val, at.get(node.random) ?? null]));
  }
  return plain(value);
}

function same(got, want, order) {
  const sorted = (list, deep) => Array.isArray(list) ? list.map((v) => JSON.stringify(deep ? sorted(v) : v)).sort() : list;
  const key = (v) => JSON.stringify(order ? sorted(v, order === "deep") : v);
  return key(got) === key(want);
}

function call(main, spec, args) {
  if (spec.class) {
    const [[, ...first], ...calls] = args, thing = new main(...first);
    return [null, ...calls.map(([name, ...rest]) => {
      if (typeof thing[camel(name)] !== "function") throw new TypeError(`${spec.class} has no method ${camel(name)}`);
      return plain(thing[camel(name)](...rest));
    })];
  }
  const values = args.map((v, i) => build(spec.args[i]?.split(":")[1]?.trim(), v));
  const got = main(...values);
  return spec.gives === "first" ? plain(values[0]) : show(spec.gives, got, values[0]);
}

// What console.log writes: text as it is, the rest as JSON, and whatever JSON cannot hold in its own words.
function text(value) {
  if (typeof value === "string" || value === undefined) return String(value);
  try { return JSON.stringify(plain(value)); } catch { return String(value); }
}

// The function or the class the tests will call. The first line of the solution stays the first line of the code.
function load(strip, source, spec, print = () => {}) {
  const wanted = spec.class ?? camel(spec.name);
  const write = (...values) => print(values.map(text).join(" "));
  const given = { ...GIVEN, console: { log: write, info: write, debug: write, warn: write, error: write } };
  const found = (0, eval)(`(({ ${Object.keys(given)} }) => (() => { "use strict"; ${strip(source)}
    return typeof ${wanted} === "undefined" ? undefined : ${wanted}; })())
    //# sourceURL=solution.ts`)(given);
  if (!found) throw new ReferenceError(`the code does not define ${wanted}`);
  return found;
}

// TypeError: x is not a function (line 4), where the line is a line of the solution.
function explain(error) {
  if (!(error instanceof Error)) return `Error: ${text(error)}`;
  const line = error.loc?.line ?? /solution\.ts:(\d+)/.exec(error.stack)?.[1];
  return `${error.name}: ${error.message.replace(/ \(\d+:\d+\)$/, "")}` + (line ? ` (line ${line})` : "");
}

function check(strip, source, spec, cases, reference = "") {
  try { load(strip, source, spec); } catch (error) { return { error: explain(error) }; }
  return { rows: cases.map((one) => {
    const row = { ok: false }, fresh = () => JSON.parse(JSON.stringify(one.args));   // a solution may change its input
    let printed = "";
    const print = (line) => { if (printed.length < 2000) printed += line + "\n"; };
    try {
      row.want = "want" in one ? one.want : call(load(strip, reference, spec), spec, fresh());
      row.got = call(load(strip, source, spec, print), spec, fresh());
      row.ok = same(row.got, row.want, spec.order);
    } catch (error) { row.error = explain(error); }
    row.printed = printed.trimEnd().slice(0, 2000);
    return row;
  }) };
}
