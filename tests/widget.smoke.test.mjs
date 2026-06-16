import test from "node:test";
import assert from "node:assert/strict";
import { loadWidgetModules } from "./helpers/load-widget-modules.mjs";

const loaded = await loadWidgetModules();
const { createDefaultSlotRegistry, reduceSlotRegistry } = loaded.state;
const { SubagentGridWidget } = loaded.widget;

test.after(() => {
  loaded.cleanup();
});

function theme() {
  return {
    fg: (_token, text) => text,
    bold: (text) => text,
  };
}

test("SubagentGridWidget renders 3x2 grid within width", () => {
  const registry = createDefaultSlotRegistry(1000);
  const widget = new SubagentGridWidget(registry, theme());

  const width = 96;
  const lines = widget.render(width);

  assert.ok(lines.length > 0);
  for (const line of lines) {
    assert.ok(line.length <= width, `line exceeds width: ${line.length} > ${width}`);
  }
});

test("SubagentGridWidget reflects running Slot data", () => {
  let registry = createDefaultSlotRegistry(1000);

  registry = reduceSlotRegistry(registry, {
    type: "assign_slot",
    slotId: "slot-1",
    assignment: "worker",
    timestamp: 1100,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_started",
    slotId: "slot-1",
    runId: "run-1",
    timestamp: 1200,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_tools",
    slotId: "slot-1",
    runId: "run-1",
    toolsStarted: 4,
    toolsCompleted: 3,
    blockedToolCalls: 1,
    timestamp: 1300,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_event_line",
    slotId: "slot-1",
    runId: "run-1",
    line: "+8s [assistant] done",
    timestamp: 1400,
  });

  const widget = new SubagentGridWidget(registry, theme());
  const lines = widget.render(120).join("\n");

  assert.match(lines, /worker/);  assert.match(lines, /RUNNING/);
  assert.match(lines, /tools: 3\/4 blocked:1/);
  assert.match(lines, /\+8s \[assistant\] done/);
});

test("SubagentGridWidget uses narrow fallback when width too small", () => {
  const registry = createDefaultSlotRegistry(1000);
  const widget = new SubagentGridWidget(registry, theme());

  const width = 20;
  const lines = widget.render(width);

  assert.ok(lines.some((line) => line.startsWith("subagent-grid")));
  for (const line of lines) {
    assert.ok(line.length <= width, `line exceeds width: ${line.length} > ${width}`);
  }
});

test("SubagentGridWidget shows active preset and mode in banner", () => {
  const registry = createDefaultSlotRegistry(1000);
  const widget = new SubagentGridWidget(registry, theme(), {
    active: false,
    frame: 0,
    progress: 1,
    presetName: "feature-work",
    presetMode: "chain",
  });

  const lines = widget.render(120).join("\n");

  assert.match(lines, /preset:feature-work/);
  assert.match(lines, /mode:chain/);
});

test("SubagentGridWidget keeps ANSI escapes balanced in wide layout", () => {
  const registry = createDefaultSlotRegistry(1000);
  const widget = new SubagentGridWidget(registry, {
    fg: (_token, text) => `\u001b[31m${text}\u001b[0m`,
    bold: (text) => `\u001b[1m${text}\u001b[0m`,
  });

  const plainLines = widget.render(120).map((line) => line.replace(/\u001b\[[0-9;]*m/g, ""));

  for (const line of plainLines) {
    assert.doesNotMatch(line, /\u001b/, "dangling ANSI escape in widget line");
  }

  assert.match(plainLines.join("\n"), /┌/);
  assert.match(plainLines.join("\n"), /└/);
});
