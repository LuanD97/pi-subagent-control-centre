import test from "node:test";
import assert from "node:assert/strict";

const {
  detectMutatingTools,
  normalizeModelList,
  parseAssignmentScope,
  resolveLaunchModel,
} = await import("../.pi/extensions/subagent-control-centre/policies.ts");

test("parseAssignmentScope accepts project/user/both", () => {
  assert.equal(parseAssignmentScope("project"), "project");
  assert.equal(parseAssignmentScope("user"), "user");
  assert.equal(parseAssignmentScope("both"), "both");
  assert.equal(parseAssignmentScope(" BOTH "), "both");
  assert.equal(parseAssignmentScope("invalid"), null);
});

test("normalizeModelList parses comma/space/newline list", () => {
  const models = normalizeModelList("a/b, c/d\n e/f");
  assert.deepEqual(models, ["a/b", "c/d", "e/f"]);
});

test("detectMutatingTools finds edit/write/bash once", () => {
  const mutating = detectMutatingTools(["read", "EDIT", "write", "bash", "write"]);
  assert.deepEqual(mutating, ["edit", "write", "bash"]);
});

test("resolveLaunchModel uses Assignment model when allowed", () => {
  const result = resolveLaunchModel("vendor/model-a", {
    allowlist: ["vendor/model-a", "vendor/model-b"],
    fallbackModel: "vendor/model-b",
  });

  assert.equal(result.ok, true);
  assert.equal(result.chosenModel, "vendor/model-a");
  assert.equal(result.remappedFrom, undefined);
});

test("resolveLaunchModel remaps disallowed Assignment model to fallback", () => {
  const result = resolveLaunchModel("vendor/model-x", {
    allowlist: ["vendor/model-a", "vendor/model-b"],
    fallbackModel: "vendor/model-b",
  });

  assert.equal(result.ok, true);
  assert.equal(result.chosenModel, "vendor/model-b");
  assert.equal(result.remappedFrom, "vendor/model-x");
});

test("resolveLaunchModel blocks when allowlist missing", () => {
  const result = resolveLaunchModel("vendor/model-a", {
    allowlist: [],
    fallbackModel: "vendor/model-a",
  });

  assert.equal(result.ok, false);
  assert.match(result.reason ?? "", /allowlist empty/i);
});

test("resolveLaunchModel blocks when fallback outside allowlist", () => {
  const result = resolveLaunchModel("vendor/model-a", {
    allowlist: ["vendor/model-a"],
    fallbackModel: "vendor/model-b",
  });

  assert.equal(result.ok, false);
  assert.match(result.reason ?? "", /Fallback model not in allowlist/i);
});
