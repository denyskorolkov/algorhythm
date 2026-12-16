// The runner of code/typescript/run.js for the tests: jobs come in as JSON, one answer goes out for each.
// Node strips the types here, Sucrase does it on the page, and both leave the lines where they were.
const { stripTypeScriptTypes } = require("module");
const { checker, jobs } = JSON.parse(require("fs").readFileSync(0, "utf8"));
const check = new Function(`${checker}; return check;`)();
process.removeAllListeners("warning");                         // "type stripping is experimental"
console.log(JSON.stringify(jobs.map((job) => check(stripTypeScriptTypes, ...job))));
