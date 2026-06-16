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
