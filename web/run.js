// Runs a reader's solution in a worker: the page stays alive and an endless loop can be stopped.
// code/<name>/language.toml says which engine a language needs, code/<name>/run.* does the checking.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const SUCRASE = "https://cdn.jsdelivr.net/npm/sucrase@3.35.0/+esm";   // jsDelivr serves 3.35.1 with a broken dependency
const ENGINES = {
  pyodide: {
    size: 6,      // MB to download on the first run, shown to the reader
    worker: (checker) => `
      const ready = (async () => {
        const { loadPyodide } = await import("${PYODIDE}pyodide.mjs");
        const py = await loadPyodide({ indexURL: "${PYODIDE}" });
        py.runPython(${JSON.stringify(checker)});
        return [py.globals.get("check_json"), py.globals.get("trace_json")];
      })();
      ready.then(() => postMessage({ ready: true }), () => postMessage({ failed: true }));
      onmessage = async ({ data: [what, ...rest] }) => { const [check, trace] = await ready; postMessage(JSON.parse((what === "trace" ? trace : check)(...rest))); };`,
  },
  sucrase: {       // only removes the types, the browser runs the rest itself
    size: 0.1,
    worker: (checker) => `${checker}
      const ready = import("${SUCRASE}").then(({ transform }) =>
        (source) => transform(source, { transforms: ["typescript"], disableESTransforms: true }).code);
      ready.then(() => postMessage({ ready: true }), () => postMessage({ failed: true }));
      onmessage = async ({ data: [, source, spec, cases, reference] }) =>
        postMessage(check(await ready, source, JSON.parse(spec), JSON.parse(cases), reference));`,
  },
};

// Chrome refuses a module worker from a blob when the page is opened as a local file, but takes one from a data: address.
const address = (code) => location.protocol === "file:" ? "data:text/javascript," + encodeURIComponent(code)
  : URL.createObjectURL(new Blob([code], { type: "text/javascript" }));

function makeRunner(engine, checker, seconds = 10) {
  let worker = null, loaded = false, finish = null, timer = 0;
  const end = (result, kill) => {
    clearTimeout(timer);
    if (kill) { worker?.terminate(); worker = null; loaded = false; }
    finish?.(result);
    finish = null;
  };
  const watch = () => { timer = setTimeout(() => end({ slow: seconds }, true), seconds * 1000); };
  // tell("loading" | "running") reports progress; resolves to what the checker says, { slow }, { failed } or { stopped }
  const send = (message, tell) => {
    if (!worker) {
      worker = new Worker(address(ENGINES[engine].worker(checker)), { type: "module" });
      worker.onerror = () => end({ failed: true }, true);
      worker.onmessage = ({ data }) => {
        if (data.ready) { loaded = true; if (finish) { finish.tell("running"); watch(); } }
        else end(data, data.failed);
      };
    }
    return new Promise((resolve) => {
      finish = Object.assign(resolve, { tell });
      worker.postMessage(message);
      if (loaded) { tell("running"); watch(); } else tell("loading");
    });
  };
  return {
    stop: () => end({ stopped: true }, true),
    run: (source, spec, cases, reference, tell) => send(["check", source, JSON.stringify(spec), JSON.stringify(cases), reference], tell),     // { rows } or { error }
    trace: (source, spec, args, tell) => send(["trace", source, JSON.stringify(spec), JSON.stringify(args)], tell),                           // { frames, marks, got } or { error }
  };
}
