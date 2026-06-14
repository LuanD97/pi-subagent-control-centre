import test from "node:test";
import assert from "node:assert/strict";

const { createDefaultSlotRegistry, reduceSlotRegistry } = await import(
  "../.pi/extensions/subagent-control-centre/state.ts"
);

test("run lifecycle stores last Run snapshot on finish", () => {
  let registry = createDefaultSlotRegistry(1000);

  registry = reduceSlotRegistry(registry, {
    type: "assign_slot",
    slotId: "slot-1",
    assignment: "myteam.worker",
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
    toolsStarted: 3,
    toolsCompleted: 2,
    blockedToolCalls: 1,
    timestamp: 1300,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_event_line",
    slotId: "slot-1",
    runId: "run-1",
    line: "+5s [assistant] done",
    timestamp: 1400,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_state",
    slotId: "slot-1",
    runId: "run-1",
    state: "finished",
    timestamp: 1500,
  });

  const slot = registry.slots["slot-1"];
  assert.equal(slot.state, "finished");
  assert.equal(slot.activeRun, null);
  assert.ok(slot.lastRun);
  assert.equal(slot.lastRun.runId, "run-1");
  assert.equal(slot.lastRun.toolsStarted, 3);
  assert.equal(slot.lastRun.toolsCompleted, 2);
  assert.equal(slot.lastRun.blockedToolCalls, 1);
  assert.equal(slot.lastRun.lastEventLine, "+5s [assistant] done");
});

test("thinking stream suppressed from tile event line", () => {
  let registry = createDefaultSlotRegistry(1000);

  registry = reduceSlotRegistry(registry, {
    type: "assign_slot",
    slotId: "slot-2",
    assignment: "myteam.reviewer",
    timestamp: 1100,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_started",
    slotId: "slot-2",
    runId: "run-2",
    timestamp: 1200,
  });

  const before = registry.slots["slot-2"].activeRun?.lastEventLine;

  registry = reduceSlotRegistry(registry, {
    type: "run_event_line",
    slotId: "slot-2",
    runId: "run-2",
    line: "+2s [thinking] hidden",
    timestamp: 1300,
  });

  const after = registry.slots["slot-2"].activeRun?.lastEventLine;
  assert.equal(after, before);
});

test("no-op run_event_line returns same registry reference", () => {
  let registry = createDefaultSlotRegistry(1000);

  registry = reduceSlotRegistry(registry, {
    type: "assign_slot",
    slotId: "slot-3",
    assignment: "myteam.worker",
    timestamp: 1100,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_started",
    slotId: "slot-3",
    runId: "run-3",
    timestamp: 1200,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_event_line",
    slotId: "slot-3",
    runId: "run-3",
    line: "+1s [assistant] hi",
    timestamp: 1300,
  });

  const same = reduceSlotRegistry(registry, {
    type: "run_event_line",
    slotId: "slot-3",
    runId: "run-3",
    line: "+1s [assistant] hi",
    timestamp: 1400,
  });

  assert.equal(same, registry);
});

test("no-op run_tools returns same registry reference", () => {
  let registry = createDefaultSlotRegistry(1000);

  registry = reduceSlotRegistry(registry, {
    type: "assign_slot",
    slotId: "slot-4",
    assignment: "myteam.worker",
    timestamp: 1100,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_started",
    slotId: "slot-4",
    runId: "run-4",
    timestamp: 1200,
  });

  registry = reduceSlotRegistry(registry, {
    type: "run_tools",
    slotId: "slot-4",
    runId: "run-4",
    toolsStarted: 2,
    toolsCompleted: 1,
    blockedToolCalls: 0,
    timestamp: 1300,
  });

  const same = reduceSlotRegistry(registry, {
    type: "run_tools",
    slotId: "slot-4",
    runId: "run-4",
    toolsStarted: 2,
    toolsCompleted: 1,
    blockedToolCalls: 0,
    timestamp: 1400,
  });

  assert.equal(same, registry);
});
