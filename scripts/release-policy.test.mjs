import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { assertProductionCheckout } from "./production-git.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const sha = "a".repeat(40);
function checkout({ branch = "prod", dirty = "", remote = `${sha}\trefs/heads/prod`, offline = false, top = root } = {}) {
  const calls = [];
  const run = (args) => {
    calls.push(args);
    if (args[0] === "ls-remote" && offline) throw new Error("remote unavailable");
    if (args.join(" ") === "rev-parse --show-toplevel") return top;
    if (args[0] === "symbolic-ref") return branch;
    if (args[0] === "status") return dirty;
    if (args.join(" ") === "rev-parse HEAD") return sha;
    if (args[0] === "ls-remote") return remote;
    throw new Error(`Unexpected Git read: ${args.join(" ")}`);
  };
  return { run, calls };
}

test("a clean prod checkout must match the current remote commit", () => {
  const state = checkout();
  assert.equal(assertProductionCheckout(root, state.run), sha);
  assert.deepEqual(state.calls.at(-1), ["ls-remote", "--exit-code", "--refs", "origin", "refs/heads/prod"]);
});
test("development branches and dirty prod cannot reach the remote check", () => {
  for (const options of [{ branch: "main" }, { dirty: " M src/app/page.tsx" }, { dirty: "?? unpublished.txt" }]) {
    const state = checkout(options);
    assert.throws(() => assertProductionCheckout(root, state.run), /require/);
    assert.equal(state.calls.some((args) => args[0] === "ls-remote"), false);
  }
});
test("stale, missing, and unreachable production refs fail closed", () => {
  for (const options of [{ remote: `${"b".repeat(40)}\trefs/heads/prod` }, { remote: "" }, { remote: `${sha}\trefs/heads/main` }, { offline: true }]) {
    assert.throws(() => assertProductionCheckout(root, checkout(options).run));
  }
});
test("a parent repository cannot authorize deploying this project", () => {
  assert.throws(() => assertProductionCheckout(root, checkout({ top: fileURLToPath(new URL("../../", import.meta.url)) }).run), /own repository/);
});
