import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { mapRuntimeEventToAction, parseMockRuntimeEvent } from "./subagent-control-centre/events";
import { LaunchController } from "./subagent-control-centre/launch";
import { SlotEventLogger } from "./subagent-control-centre/logging";
import { parseAssignmentScope, type AssignmentScope } from "./subagent-control-centre/policies";
import {
  createDefaultSlotRegistry,
  DEFAULT_SLOT_COUNT,
  reduceSlotRegistry,
  SLOT_IDS,
  summarizeStates,
  type SlotId,
  type SlotRegistry,
  type SlotRegistryAction,
} from "./subagent-control-centre/state";
import { SubagentGridWidget, type BannerAnimationState } from "./subagent-control-centre/widget";
import {
  buildPresetApplyPlan,
  discoverTeamPresets,
  expandedPreview,
  expectedPresetPaths,
  namesOnlyPreview,
  presetPickerLabel,
  type TeamPreset,
} from "./subagent-control-centre/presets";
import { hasBuiltinAgentPack } from "./subagent-control-centre/agents";

const STATUS_KEY = "subagent-control-centre";
const WIDGET_KEY = "subagent-grid";
const PRESET_PREVIEW_WIDGET_KEY = "subagent-preset-preview";
const INTRO_DURATION_MS = 1_800;
const INTRO_FRAME_MS = 120;

function renderDiagnostics(
  ctx: ExtensionContext,
  registry: SlotRegistry,
  assignmentScope: AssignmentScope,
  bannerAnimation?: BannerAnimationState,
): void {
  const counts = summarizeStates(registry);
  const status = [
    `slots:${DEFAULT_SLOT_COUNT}`,
    `scope:${assignmentScope}`,
    bannerAnimation?.presetName && bannerAnimation.presetMode ? `preset:${bannerAnimation.presetName}` : null,
    bannerAnimation?.presetName && bannerAnimation.presetMode ? `mode:${bannerAnimation.presetMode}` : null,
    `running:${counts.running}`,
    `failed:${counts.failed}`,
    `timeouts:${counts.interrupt_timeout}`,
    `unresolved:${counts.unresolved}`,
  ].filter(Boolean).join(" ");

  ctx.ui.setStatus(STATUS_KEY, status);
  ctx.ui.setWidget(WIDGET_KEY, (_tui, theme) => new SubagentGridWidget(registry, theme, bannerAnimation), {
    placement: "belowEditor",
  });
}

function toSlotId(raw: string): SlotId | null {
  const value = raw.trim();
  if (!SLOT_IDS.includes(value as SlotId)) return null;
  return value as SlotId;
}

function missingPresetsMessage(cwd: string): string {
  const paths = expectedPresetPaths(cwd);
  return [
    "No Team Presets found.",
    `project: ${paths.project}`,
    `user: ${paths.user}`,
  ].join(" ");
}

function parsePresetArgs(rawArgs: string): { query: string; expanded: boolean } {
  const parts = rawArgs
    .split(" ")
    .map((part) => part.trim())
    .filter(Boolean);

  let expanded = false;
  const queryParts: string[] = [];

  for (const part of parts) {
    if (part === "--expand" || part === "-x") {
      expanded = true;
    } else {
      queryParts.push(part);
    }
  }

  return {
    query: queryParts.join(" "),
    expanded,
  };
}

async function resolvePresetSelection(
  ctx: ExtensionContext,
  presets: TeamPreset[],
  query: string,
): Promise<TeamPreset | null> {
  if (presets.length === 0) return null;

  if (!query) {
    const labels = presets.map((preset) => presetPickerLabel(preset));
    const selected = await ctx.ui.select("Select Team Preset", labels, { timeout: 30_000 });
    if (!selected) return null;
    const index = labels.indexOf(selected);
    return index >= 0 ? presets[index] : null;
  }

  const exactLabel = presets.find((preset) => presetPickerLabel(preset) === query);
  if (exactLabel) return exactLabel;

  const byName = presets.filter((preset) => preset.name === query);
  if (byName.length === 1) return byName[0];

  if (byName.length > 1) {
    const labels = byName.map((preset) => presetPickerLabel(preset));
    const selected = await ctx.ui.select(`Preset name collision: ${query}`, labels, {
      timeout: 30_000,
    });
    if (!selected) return null;
    const index = labels.indexOf(selected);
    return index >= 0 ? byName[index] : null;
  }

  const partial = presets.filter((preset) => presetPickerLabel(preset).includes(query));
  if (partial.length === 1) return partial[0];

  if (partial.length > 1) {
    const labels = partial.map((preset) => presetPickerLabel(preset));
    const selected = await ctx.ui.select(`Choose preset matching: ${query}`, labels, {
      timeout: 30_000,
    });
    if (!selected) return null;
    const index = labels.indexOf(selected);
    return index >= 0 ? partial[index] : null;
  }

  return null;
}

export default function subagentControlCentre(pi: ExtensionAPI): void {
  let registry = createDefaultSlotRegistry();

  let eventLogger: SlotEventLogger | null = null;
  let introTimer: ReturnType<typeof setInterval> | null = null;
  let introFrame = 0;
  let assignmentScope: AssignmentScope = "both";
  let activePreset: { name: string; mode: "chain" | "parallel" } | null = null;
  let bannerAnimation: BannerAnimationState = { active: false, frame: 0, progress: 1 };

  const renderGrid = (ctx: ExtensionContext): void => {
    const bannerState = activePreset
      ? { ...bannerAnimation, presetName: activePreset.name, presetMode: activePreset.mode }
      : bannerAnimation;
    renderDiagnostics(ctx, registry, assignmentScope, bannerState);
  };

  const stopIntroAnimation = (): void => {
    if (introTimer) {
      clearInterval(introTimer);
      introTimer = null;
    }

    bannerAnimation = {
      active: false,
      frame: introFrame,
      progress: 1,
    };
  };

  const startIntroAnimation = (ctx: ExtensionContext): void => {
    stopIntroAnimation();

    const startedAt = Date.now();
    introFrame = 0;
    bannerAnimation = {
      active: true,
      frame: 0,
      progress: 0,
    };

    renderGrid(ctx);

    introTimer = setInterval(() => {
      introFrame += 1;
      const progress = Math.min(1, (Date.now() - startedAt) / INTRO_DURATION_MS);
      bannerAnimation = {
        active: progress < 1,
        frame: introFrame,
        progress,
      };

      renderGrid(ctx);

      if (progress >= 1) {
        stopIntroAnimation();
        renderGrid(ctx);
      }
    }, INTRO_FRAME_MS);
  };

  const applyAction = (ctx: ExtensionContext, action: SlotRegistryAction): void => {
    registry = reduceSlotRegistry(registry, action);
    eventLogger?.logAction(action);
    renderGrid(ctx);
  };

  const launchController = new LaunchController(
    () => registry,
    (ctx, action) => applyAction(ctx, action),
  );
  launchController.setAssignmentScope(assignmentScope);

  pi.on("session_start", async (_event, ctx) => {
    eventLogger = new SlotEventLogger(ctx.cwd);
    eventLogger.logSystem("session_start", { cwd: ctx.cwd });
    startIntroAnimation(ctx);

    if (!hasBuiltinAgentPack()) {
      const wantsInstall = await ctx.ui.confirm(
        "pi-subagents not found",
        [
          "Upstream builtin roles are unavailable in this environment.",
          "Install pi-subagents to get planner, worker, reviewer, researcher, context-builder, validator, and oracle.",
          "Want install guidance?",
        ].join("\n"),
      );

      if (wantsInstall) {
        ctx.ui.notify(
          "Install pi-subagents in your Pi environment, then relaunch this session to load upstream builtin roles.",
          "warning",
        );
      }
    }

    ctx.ui.notify("Subagent Control Centre loaded (state + grid + launch + presets).", "info");
  });

  pi.on("session_shutdown", async () => {
    eventLogger?.logSystem("session_shutdown");
    stopIntroAnimation();
    launchController.dispose();
  });

  pi.registerCommand("scc-state", {
    description: "Show Subagent Control Centre state diagnostics",
    handler: async (_args, ctx) => {
      renderGrid(ctx);
      ctx.ui.notify("SCC diagnostics refreshed.", "info");
    },
  });

  pi.registerCommand("scc-assignment-scope", {
    description: "Show active Assignment discovery scope",
    handler: async (_args, ctx) => {
      ctx.ui.notify(
        `Assignment scope: ${assignmentScope} (project precedence when scope=both).`,
        "info",
      );
    },
  });

  pi.registerCommand("scc-assignment-scope-set", {
    description: "Set Assignment discovery scope: /scc-assignment-scope-set <project|user|both>",
    handler: async (args, ctx) => {
      const scope = parseAssignmentScope(args ?? "");
      if (!scope) {
        ctx.ui.notify("Usage: /scc-assignment-scope-set <project|user|both>", "warning");
        return;
      }

      assignmentScope = scope;
      launchController.setAssignmentScope(scope);
      renderGrid(ctx);
      ctx.ui.notify(`Assignment scope set: ${scope} (project precedence on collision).`, "info");
    },
  });

  pi.registerCommand("scc-log-path", {
    description: "Show structured Slot/Run log path",
    handler: async (_args, ctx) => {
      if (!eventLogger) {
        eventLogger = new SlotEventLogger(ctx.cwd);
      }
      ctx.ui.notify(`SCC log path: ${eventLogger.filePath}`, "info");
    },
  });

  pi.registerCommand("scc-slot", {
    description: "Show Slot details: /scc-slot <slot-id>",
    handler: async (args, ctx) => {
      const slotId = (args ?? "").trim() as keyof typeof registry.slots;
      const slot = registry.slots[slotId];
      if (!slot) {
        ctx.ui.notify("Usage: /scc-slot <slot-1..slot-6>", "warning");
        return;
      }

      const run = slot.activeRun ?? slot.lastRun;
      const details = [
        `${slot.slotId}`,
        `state=${slot.state}`,
        `assignment=${slot.assignment ?? "<none>"}`,
        `run=${run?.runId ?? "-"}`,
        `error=${run?.error ?? "-"}`,
        `event=${run?.lastEventLine ?? "-"}`,
      ].join(" | ");
      ctx.ui.notify(details, "info");
    },
  });

  pi.registerCommand("scc-reset", {
    description: "Reset Slot registry to default 6 empty Slots",
    handler: async (_args, ctx) => {
      launchController.dispose();
      registry = createDefaultSlotRegistry();
      activePreset = null;
      renderGrid(ctx);
      ctx.ui.notify("SCC registry reset.", "info");
    },
  });

  pi.registerCommand("scc-assign", {
    description: "Assign agent to Slot: /scc-assign <slot-id> <assignment>",
    handler: async (args, ctx) => {
      await launchController.assignSlot(ctx, args ?? "");
    },
  });

  pi.registerCommand("scc-assign-pick", {
    description: "Pick Assignment interactively: /scc-assign-pick <slot-id>",
    handler: async (args, ctx) => {
      const slotId = toSlotId(args ?? "");
      if (!slotId) {
        ctx.ui.notify("Usage: /scc-assign-pick <slot-1..slot-6>", "warning");
        return;
      }

      const selected = await launchController.pickAssignmentForSlot(ctx, slotId, "Pick Assignment");
      if (!selected) {
        ctx.ui.notify(`No Assignment selected for ${slotId}.`, "info");
        return;
      }

      await launchController.setSlotAssignment(ctx, slotId, selected, {
        sourceLabel: "picker",
      });
    },
  });

  pi.registerCommand("scc-substitute", {
    description: "Resolve UNRESOLVED Slot: /scc-substitute <slot-id>",
    handler: async (args, ctx) => {
      const slotId = toSlotId(args ?? "");
      if (!slotId) {
        ctx.ui.notify("Usage: /scc-substitute <slot-1..slot-6>", "warning");
        return;
      }

      const slot = registry.slots[slotId];
      if (slot.state !== "unresolved") {
        ctx.ui.notify(`Slot ${slotId} not UNRESOLVED.`, "info");
        return;
      }

      const selected = await launchController.pickAssignmentForSlot(ctx, slotId, "Substitute Assignment");
      if (!selected) {
        ctx.ui.notify(`No substitute selected for ${slotId}.`, "info");
        return;
      }

      await launchController.setSlotAssignment(ctx, slotId, selected, {
        sourceLabel: "substitute",
      });
    },
  });

  pi.registerCommand("scc-preset-list", {
    description: "List Team Presets from project + user scope",
    handler: async (_args, ctx) => {
      const presets = discoverTeamPresets(ctx.cwd);
      if (presets.length === 0) {
        ctx.ui.notify(missingPresetsMessage(ctx.cwd), "warning");
        return;
      }

      const lines = presets.map((preset) => `${presetPickerLabel(preset)} <- ${preset.storagePath}`);
      ctx.ui.setWidget(PRESET_PREVIEW_WIDGET_KEY, lines, { placement: "belowEditor" });
      ctx.ui.notify(`Listed ${presets.length} Team Presets.`, "info");
    },
  });

  pi.registerCommand("scc-preset-preview", {
    description: "Preview preset: /scc-preset-preview [name|name [scope]] [--expand]",
    handler: async (args, ctx) => {
      const { query, expanded } = parsePresetArgs(args ?? "");
      const presets = discoverTeamPresets(ctx.cwd);
      if (presets.length === 0) {
        ctx.ui.notify(missingPresetsMessage(ctx.cwd), "warning");
        return;
      }

      const preset = await resolvePresetSelection(ctx, presets, query);
      if (!preset) {
        ctx.ui.notify(`Preset not found: ${query || "(selection canceled)"}`, "warning");
        return;
      }

      const agents = launchController.getAvailableAgents(ctx.cwd);
      const lines = expanded ? expandedPreview(preset, agents) : namesOnlyPreview(preset);
      const header = `${presetPickerLabel(preset)} <- ${preset.storagePath}`;
      ctx.ui.setWidget(PRESET_PREVIEW_WIDGET_KEY, [header, ...lines], { placement: "belowEditor" });
      ctx.ui.notify(`Previewed ${presetPickerLabel(preset)}${expanded ? " (expanded)" : ""}.`, "info");
    },
  });

  pi.registerCommand("scc-preset-preview-clear", {
    description: "Clear preset preview widget",
    handler: async (_args, ctx) => {
      ctx.ui.setWidget(PRESET_PREVIEW_WIDGET_KEY, undefined, { placement: "belowEditor" });
      ctx.ui.notify("Preset preview cleared.", "info");
    },
  });

  const applyPresetHandler = async (args: string | undefined, ctx: ExtensionContext): Promise<void> => {
    const presets = discoverTeamPresets(ctx.cwd);
    if (presets.length === 0) {
      ctx.ui.notify(missingPresetsMessage(ctx.cwd), "warning");
      return;
    }

    const preset = await resolvePresetSelection(ctx, presets, (args ?? "").trim());
    if (!preset) {
      ctx.ui.notify(`Preset not found: ${(args ?? "").trim() || "(selection canceled)"}`, "warning");
      return;
    }

    const confirm = await ctx.ui.confirm(
      "Apply Team Preset",
      [
        `Preset: ${presetPickerLabel(preset)}`,
        `Source: ${preset.storagePath}`,
        "Policy: full replacement (unmatched Slots cleared).",
        "",
        ...namesOnlyPreview(preset),
      ].join("\n"),
    );

    if (!confirm) {
      ctx.ui.notify(`Preset apply canceled: ${presetPickerLabel(preset)}`, "info");
      return;
    }

    const unresolved: Array<{ slotId: SlotId; missingAssignment: string }> = [];
    let assigned = 0;
    let cleared = 0;
    let canceled = 0;
    let interruptTimeout = 0;

    const applyPlan = buildPresetApplyPlan(preset);

    for (const step of applyPlan) {
      if (step.action === "assign") {
        const result = await launchController.setSlotAssignment(ctx, step.slotId, step.assignment!, {
          sourceLabel: `preset:${preset.name}`,
          silent: true,
        });

        if (result === "assigned") assigned += 1;
        else if (result === "unresolved") unresolved.push({ slotId: step.slotId, missingAssignment: step.assignment! });
        else if (result === "canceled") canceled += 1;
        else if (result === "interrupt_timeout") interruptTimeout += 1;
        continue;
      }

      const result = await launchController.clearSlotAssignment(ctx, step.slotId, {
        sourceLabel: `preset:${preset.name}`,
        silent: true,
      });

      if (result === "cleared") cleared += 1;
      else if (result === "canceled") canceled += 1;
      else if (result === "interrupt_timeout") interruptTimeout += 1;
    }

    let substitutesResolved = 0;
    let substitutesRemaining = 0;

    for (const item of unresolved) {
      const selected = await launchController.pickAssignmentForSlot(
        ctx,
        item.slotId,
        `Substitute for ${item.slotId} (${item.missingAssignment})`,
      );

      if (!selected) {
        substitutesRemaining += 1;
        continue;
      }

      const result = await launchController.setSlotAssignment(ctx, item.slotId, selected, {
        sourceLabel: "substitute",
        silent: true,
      });

      if (result === "assigned") {
        substitutesResolved += 1;
      } else {
        substitutesRemaining += 1;
      }
    }

    activePreset = { name: preset.name, mode: preset.mode };
    renderGrid(ctx);

    const summary = [
      `Preset applied: ${presetPickerLabel(preset)}`,
      `assigned:${assigned}`,
      `cleared:${cleared}`,
      `unresolved:${unresolved.length}`,
      `substitutes_resolved:${substitutesResolved}`,
      `substitutes_remaining:${substitutesRemaining}`,
      `canceled:${canceled}`,
      `interrupt_timeout:${interruptTimeout}`,
    ].join(" ");

    ctx.ui.notify(summary, unresolved.length > 0 || substitutesRemaining > 0 ? "warning" : "info");
  };

  pi.registerCommand("scc-preset-apply", {
    description: "Apply Team Preset: /scc-preset-apply [name|name [scope]]",
    handler: async (args, ctx) => {
      await applyPresetHandler(args, ctx);
    },
  });

  pi.registerCommand("scc-launch", {
    description: "Launch Assignment on Slot: /scc-launch <slot-id> [launch prompt]",
    handler: async (args, ctx) => {
      await launchController.launchSlot(ctx, args ?? "");
    },
  });

  pi.registerCommand("scc-event", {
    description: "Apply mock Slot runtime event JSON to state engine",
    handler: async (args, ctx) => {
      const raw = args?.trim();
      if (!raw) {
        ctx.ui.notify(
          "Usage: /scc-event {\"type\":\"run.started\",\"slotId\":\"slot-1\",\"runId\":\"r-1\"}",
          "warning",
        );
        return;
      }

      try {
        const event = parseMockRuntimeEvent(raw);
        const action = mapRuntimeEventToAction(event);
        applyAction(ctx, action);
        ctx.ui.notify(`Applied ${event.type} on ${event.slotId}.`, "info");
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        ctx.ui.notify(`scc-event failed: ${message}`, "error");
      }
    },
  });
}
