import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const {
  expandedPreview,
  namesOnlyPreview,
  parsePresetDocument,
  presetPickerLabel,
  presetPlanSummary,
} = await import("../.pi/extensions/subagent-control-centre/presets.ts");

const content = readFileSync(".pi/presets/subagent-teams.json", "utf8");
const presets = parsePresetDocument(content, "project", "/repo/.pi/presets/subagent-teams.json");
const presetMap = new Map(presets.map((preset) => [preset.name, preset]));

test("scenario presets parse with mode and plan data", () => {
  const feature = presetMap.get("feature-work");
  const research = presetMap.get("research-spike");

  assert.ok(feature);
  assert.equal(feature?.mode, "chain");
  assert.equal(feature?.steps[1]?.pause, true);
  assert.equal(feature?.slots["slot-2"], "prototyper");
  assert.match(presetPickerLabel(feature), /feature-work \[chain, project\]/);
  assert.match(presetPlanSummary(feature), /step/);

  assert.ok(research);
  assert.equal(research?.mode, "parallel");
  assert.equal(research?.waves[0]?.steps.length, 4);
  assert.match(presetPickerLabel(research), /research-spike \[parallel, project\]/);
  assert.match(presetPlanSummary(research), /wave/);
});

test("preset preview includes steps waves and slot layout", () => {
  const feature = presetMap.get("feature-work");
  assert.ok(feature);

  const namesPreview = namesOnlyPreview(feature);
  assert.match(namesPreview.join("\n"), /mode: chain/);
  assert.match(namesPreview.join("\n"), /prototyper/);

  const expanded = expandedPreview(feature, [
    { runtimeName: "planner", shortName: "planner", basePrompt: "", source: "builtin", filePath: "builtin" },
    { runtimeName: "prototyper", shortName: "prototyper", basePrompt: "", source: "project", filePath: "project" },
  ]);

  assert.match(expanded.join("\n"), /steps:/);
  assert.match(expanded.join("\n"), /slot-1 -> planner/);

  const research = presetMap.get("research-spike");
  assert.ok(research);
  assert.match(expandedPreview(research, []).join("\n"), /waves:/);
});
