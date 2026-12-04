// Tiny expect() for node:test (jest cannot run the MongoDB driver in its sandbox).
const assert = require("node:assert/strict");

function matchers(actual, negate) {
  const check = (ok, msg) => assert.ok(negate ? !ok : ok, (negate ? "NOT " : "") + msg);
  return {
    toBe: (e) => check(Object.is(actual, e), `expected ${JSON.stringify(actual)} to be ${JSON.stringify(e)}`),
    toEqual: (e) => check((() => { try { assert.deepEqual(actual, e); return true; } catch { return false; } })(), `expected ${JSON.stringify(actual)} to equal ${JSON.stringify(e)}`),
    toBeTruthy: () => check(!!actual, `expected ${JSON.stringify(actual)} to be truthy`),
    toBeGreaterThan: (e) => check(actual > e, `expected ${actual} > ${e}`),
    toBeGreaterThanOrEqual: (e) => check(actual >= e, `expected ${actual} >= ${e}`),
    toHaveLength: (n) => check(actual.length === n, `expected length ${actual.length} to be ${n}`),
    toMatch: (re) => check(re.test(actual), `expected ${actual} to match ${re}`),
  };
}
module.exports = (actual) => ({ ...matchers(actual, false), not: matchers(actual, true) });
