import test from "node:test";
import assert from "node:assert/strict";

const { loadExtensionModules } = await import("./helpers/load-extension-modules.mjs");
const { parseDeployArgs } = await import("../.pi/extensions/subagent-control-centre/launch.ts");

function createStubPi() {
  const commands = [];
  const events = new Map();

  return {
    commands,
    events,
    on(name, handler) {
      events.set(name, handler);
    },
    registerCommand(name, spec) {
      commands.push({ name, spec });
    },
  };
}

function createStubCtx() {
  return {
    cwd: process.cwd(),
    sessionManager: {
      getSessionFile: () => null,
    },
    ui: {
      notify: () => undefined,
      confirm: async () => false,
      select: async () => null,
      input: async () => null,
      setStatus: () => undefined,
      setWidget: () => undefined,
    },
  };
}

test("parseDeployArgs handles chain/preset/slot forms", () => {
  assert.deepEqual(parseDeployArgs('chain feature-work "Fix auth flow"'), {
    mode: "chain",
    targetToken: "feature-work",
    targetType: "preset",
    prompt: "Fix auth flow",
    explicitMode: true,
  });

  assert.deepEqual(parseDeployArgs("research-spike Explore options"), {
    mode: "chain",
    targetToken: "research-spike",
    targetType: "preset",
    prompt: "Explore options",
    explicitMode: false,
  });

  assert.deepEqual(parseDeployArgs("1 Single-slot run"), {
    mode: "chain",
    targetToken: "slot-1",
    targetType: "slot",
    prompt: "Single-slot run",
    explicitMode: false,
  });

  assert.deepEqual(parseDeployArgs('--mode parallel feature-work "Explore options"'), {
    mode: "parallel",
    targetToken: "feature-work",
    targetType: "preset",
    prompt: "Explore options",
    explicitMode: true,
  });
});

test("extension registers only kept deploy surface", async () => {
  const { entry, cleanup } = await loadExtensionModules();
  try {
    const pi = createStubPi();
    entry.default(pi);

    const names = pi.commands.map((command) => command.name);
    assert.deepEqual(names, [
      "scc-state",
      "scc-slot",
      "scc-preset-list",
      "scc-preset-preview",
      "scc-role-pick",
      "scc-deploy",
    ]);
  } finally {
    cleanup();
  }
});

test("deploy review and parallel plan helpers render target details", async () => {
  const { entry, cleanup } = await loadExtensionModules();
  try {
    const reviewLines = entry.buildDeployReviewLines({
      title: "Deploy review",
      mode: "parallel",
      targetBranch: "main",
      preset: {
        name: "feature-work",
        mode: "parallel",
        slots: {
          "slot-1": "planner",
          "slot-2": "worker",
          "slot-3": "reviewer",
          "slot-4": "validator",
          "slot-5": "oracle",
          "slot-6": "prototyper",
        },
        steps: [],
        waves: [],
      },
    });

    assert.match(reviewLines.join("\n"), /mode: parallel/);
    assert.match(reviewLines.join("\n"), /target branch: main/);
    assert.match(reviewLines.join("\n"), /slot map:/);
    assert.doesNotMatch(reviewLines.join("\n"), /objective:/i);

    const planLines = entry.buildParallelPlanLines(
      {
        name: "feature-work",
        mode: "parallel",
        slots: {
          "slot-1": "planner",
          "slot-2": "worker",
          "slot-3": "reviewer",
          "slot-4": "validator",
          "slot-5": "oracle",
          "slot-6": "prototyper",
        },
      },
      new Map([
        ["planner", { tools: [] }],
        ["worker", { tools: ["edit", "bash"] }],
      ]),
    );

    assert.match(planLines.join("\n"), /<parallel plan> feature-work/);
    assert.match(planLines.join("\n"), /slot-1 → planner \[branch: scc\/feature-work\/slot-1\] \[read-only\]/);
    assert.match(planLines.join("\n"), /slot-2 → worker \[branch: scc\/feature-work\/slot-2\] \[mutating:edit\+bash\]/);
  } finally {
    cleanup();
  }
});

test("chain launch batches paginate beyond 6 steps", async () => {
  const { entry, cleanup } = await loadExtensionModules();
  try {
    const steps = Array.from({ length: 7 }, (_, index) => ({
      id: `step-${index + 1}`,
      agent: `agent-${index + 1}`,
      requiredInputs: [],
      notes: index === 6 ? "page 2" : undefined,
    }));

    const batches = entry.buildChainLaunchBatches({
      preset: {
        name: "feature-work",
        mode: "chain",
        steps,
        slots: {},
        waves: [],
      },
      objective: "Fix auth flow",
      targetBranch: "main",
    });

    assert.equal(batches.length, 2);
    assert.equal(batches[0].length, 6);
    assert.equal(batches[1].length, 1);
    assert.equal(batches[0][0].slotId, "slot-1");
    assert.equal(batches[1][0].slotId, "slot-1");
    assert.match(batches[1][0].prompt, /step-7/);
    assert.match(batches[1][0].prompt, /Fix auth flow/);
  } finally {
    cleanup();
  }
});
