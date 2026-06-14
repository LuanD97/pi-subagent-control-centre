import test from "node:test";
import assert from "node:assert/strict";

const { createDefaultSlotRegistry, reduceSlotRegistry, SLOT_IDS } = await import(
  "../.pi/extensions/subagent-control-centre/state.ts"
);

test("state reducer handles rapid Slot event churn", () => {
  let registry = createDefaultSlotRegistry(1000);

  for (const slotId of SLOT_IDS) {
    registry = reduceSlotRegistry(registry, {
      type: "assign_slot",
      slotId,
      assignment: `team.worker-${slotId}`,
      timestamp: 1100,
    });

    registry = reduceSlotRegistry(registry, {
      type: "run_started",
      slotId,
      runId: `run-${slotId}`,
      timestamp: 1200,
    });
  }

  const cycles = 50_000;
  const started = Date.now();

  for (let i = 0; i < cycles; i += 1) {
    const slotId = SLOT_IDS[i % SLOT_IDS.length];
    const runId = `run-${slotId}`;

    registry = reduceSlotRegistry(registry, {
      type: "run_event_line",
      slotId,
      runId,
      line: `+${i}s [assistant] event-${i}`,
      timestamp: 1300 + i,
    });

    registry = reduceSlotRegistry(registry, {
      type: "run_tools",
      slotId,
      runId,
      toolsStarted: i % 9,
      toolsCompleted: i % 7,
      blockedToolCalls: i % 3,
      timestamp: 1300 + i,
    });
  }

  const durationMs = Date.now() - started;

  assert.ok(durationMs < 2500, `event churn too slow: ${durationMs}ms`);
  assert.ok(registry.slots["slot-1"].activeRun, "expected active Run after churn");
});
