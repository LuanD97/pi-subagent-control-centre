import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { mapRuntimeEventToAction, parseMockRuntimeEvent } from "./subagent-control-centre/events.ts";
import { LaunchController, parseDeployArgs } from "./subagent-control-centre/launch.ts";
import { SlotEventLogger } from "./subagent-control-centre/logging.ts";
import { detectMutatingTools, type AssignmentScope } from "./subagent-control-centre/policies.ts";
import {
  createDefaultSlotRegistry,
  DEFAULT_SLOT_COUNT,
  reduceSlotRegistry,
  SLOT_IDS,
  normalizeSlotToken,
  summarizeStates,
  type SlotId,
  type SlotRegistry,
  type SlotRegistryAction,
} from "./subagent-control-centre/state.ts";
import { SubagentGridWidget, type BannerAnimationState } from "./subagent-control-centre/widget.ts";
import {
  buildPresetApplyPlan,
  discoverTeamPresets,
  expandedPreview,
  expectedPresetPaths,
  namesOnlyPreview,
  presetPickerLabel,
  type PresetStep,
  type TeamPreset,
} from "./subagent-control-centre/presets.ts";
import { hasBuiltinAgentPack } from "./subagent-control-centre/agents.ts";

const STATUS_KEY = "subagent-control-centre";
const WIDGET_KEY = "subagent-grid";
const PRESET_PREVIEW_WIDGET_KEY = "subagent-preset-preview";
const DEPLOY_REVIEW_WIDGET_KEY = "subagent-deploy-review";
const PARALLEL_PLAN_WIDGET_KEY = "subagent-parallel-plan";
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
  return normalizeSlotToken(raw);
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

function chunkArray<T>(items: T[], size: number): T[][] {
  if (size <= 0) return [items];
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

export interface ChainLaunchEntry {
  slotId: SlotId;
  step: PresetStep;
  prompt: string;
}

export function buildChainLaunchBatches(input: {
  preset: TeamPreset;
  objective: string;
  targetBranch: string;
}): ChainLaunchEntry[][] {
  return chunkArray(input.preset.steps, SLOT_IDS.length).map((batch) =>
    batch.map((step, index) => {
      const slotId = SLOT_IDS[index];
      if (!slotId) {
        throw new Error("Chain batch exceeds available Slot IDs.");
      }

      return {
        slotId,
        step,
        prompt: buildChainStepPrompt({
          preset: input.preset,
          objective: input.objective,
          targetBranch: input.targetBranch,
          stepLabel: step.id,
          stepAgent: step.agent,
          slotId,
          stepNotes: step.notes,
          stepInputs: step.requiredInputs,
          stepOutputs: step.expectedOutputs
            ? [step.expectedOutputs.summary, ...step.expectedOutputs.checklist].filter(Boolean)
            : undefined,
        }),
      } satisfies ChainLaunchEntry;
    }),
  );
}

function branchNameForPreset(presetName: string, slotId: SlotId): string {
  return `scc/${presetName}/${slotId}`;
}

function formatMutatingLabel(agent: { tools?: string[] } | undefined): string {
  const mutatingTools = detectMutatingTools(agent?.tools);
  return mutatingTools.length > 0 ? `mutating:${mutatingTools.join("+")}` : "read-only";
}

export function buildDeployReviewLines(input: {
  title: string;
  mode: "chain" | "parallel";
  targetBranch: string;
  preset?: TeamPreset;
  slotId?: SlotId;
}): string[] {
  const lines = [input.title, `mode: ${input.mode}`, `target branch: ${input.targetBranch}`];

  if (input.preset) {
    lines.push(`preset: ${presetPickerLabel(input.preset)}`);
    lines.push("slot map:");
    for (const slotId of SLOT_IDS) {
      const role = input.preset.slots[slotId] ?? "(clear)";
      lines.push(`  ${slotId} -> ${role}`);
    }
  }

  if (input.slotId) {
    lines.push(`slot: ${input.slotId}`);
  }

  return lines;
}

export function buildParallelPlanLines(preset: TeamPreset, agents: Map<string, { tools?: string[] }>): string[] {
  const lines = [`<parallel plan> ${preset.name}`];

  for (const slotId of SLOT_IDS) {
    const role = preset.slots[slotId] ?? "(clear)";
    const branch = branchNameForPreset(preset.name, slotId);
    const mutating = role !== "(clear)" ? formatMutatingLabel(agents.get(role)) : "read-only";
    lines.push(`${slotId} → ${role} [branch: ${branch}] [${mutating}]`);
  }

  return lines;
}

export function buildChainStepPrompt(input: {
  preset: TeamPreset;
  objective: string;
  targetBranch: string;
  stepLabel: string;
  stepAgent: string;
  slotId: SlotId;
  stepNotes?: string;
  stepInputs?: string[];
  stepOutputs?: string[];
}): string {
  return [
    `Preset: ${input.preset.name}`,
    `Mode: chain`,
    `Target branch: ${input.targetBranch}`,
    `Objective: ${input.objective || "(none)"}`,
    `Slot: ${input.slotId}`,
    `Step: ${input.stepLabel}`,
    `Role: ${input.stepAgent}`,
    input.stepNotes ? `Notes: ${input.stepNotes}` : null,
    input.stepInputs && input.stepInputs.length > 0 ? `Required inputs: ${input.stepInputs.join(", ")}` : null,
    input.stepOutputs && input.stepOutputs.length > 0 ? `Expected outputs: ${input.stepOutputs.join(", ")}` : null,
    "Execute step now.",
  ].filter(Boolean).join("\n");
}

export function buildParallelStepPrompt(input: {
  preset: TeamPreset;
  objective: string;
  targetBranch: string;
  waveId: string;
  waveTitle?: string;
  slotId: SlotId;
  role: string;
  notes?: string;
}): string {
  return [
    `Preset: ${input.preset.name}`,
    `Mode: parallel`,
    `Target branch: ${input.targetBranch}`,
    `Objective: ${input.objective || "(none)"}`,
    `Wave: ${input.waveId}${input.waveTitle ? ` (${input.waveTitle})` : ""}`,
    `Slot: ${input.slotId}`,
    `Role: ${input.role}`,
    input.notes ? `Notes: ${input.notes}` : null,
    "Execute slot now.",
  ].filter(Boolean).join("\n");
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

    ctx.ui.notify("Subagent Control Centre loaded (state + grid + deploy + presets).", "info");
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

  pi.registerCommand("scc-slot", {
    description: "Show Slot details: /scc-slot <1..6>",
    handler: async (args, ctx) => {
      const slotId = toSlotId(args ?? "");
      if (!slotId) {
        ctx.ui.notify("Usage: /scc-slot <1..6>", "warning");
        return;
      }

      const slot = registry.slots[slotId];

      const run = slot.activeRun ?? slot.lastRun;
      const details = [
        `${slot.slotId}`,
        `state=${slot.state}`,
        `role=${slot.assignment ?? "<none>"}`,
        `run=${run?.runId ?? "-"}`,
        `error=${run?.error ?? "-"}`,
        `event=${run?.lastEventLine ?? "-"}`,
      ].join(" | ");
      ctx.ui.notify(details, "info");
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

  const applyPresetPlan = async (
    ctx: ExtensionContext,
    preset: TeamPreset,
    sourceLabel: string,
  ): Promise<void> => {
    const unresolved: Array<{ slotId: SlotId; missingAssignment: string }> = [];
    let assigned = 0;
    let cleared = 0;
    let canceled = 0;
    let interruptTimeout = 0;

    const applyPlan = buildPresetApplyPlan(preset);

    for (const step of applyPlan) {
      if (step.action === "assign") {
        const result = await launchController.setSlotAssignment(ctx, step.slotId, step.assignment!, {
          sourceLabel,
          silent: true,
        });

        if (result === "assigned") assigned += 1;
        else if (result === "unresolved") unresolved.push({ slotId: step.slotId, missingAssignment: step.assignment! });
        else if (result === "canceled") canceled += 1;
        else if (result === "interrupt_timeout") interruptTimeout += 1;
        continue;
      }

      const result = await launchController.clearSlotAssignment(ctx, step.slotId, {
        sourceLabel,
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

  pi.registerCommand("scc-role-pick", {
    description: "Pick Role interactively: /scc-role-pick <1..6>",
    handler: async (args, ctx) => {
      const slotId = toSlotId(args ?? "");
      if (!slotId) {
        ctx.ui.notify("Usage: /scc-role-pick <1..6>", "warning");
        return;
      }

      const selected = await launchController.pickAssignmentForSlot(ctx, slotId, "Pick Role");
      if (!selected) {
        ctx.ui.notify(`No Role selected for ${slotId}.`, "info");
        return;
      }

      await launchController.setSlotAssignment(ctx, slotId, selected, {
        sourceLabel: "role picker",
      });
    },
  });

  pi.registerCommand("scc-deploy", {
    description: "Deploy preset or Slot: /scc-deploy <preset|1..6> [prompt] [--mode chain|parallel]",
    handler: async (args, ctx) => {
      const parsed = parseDeployArgs(args ?? "");
      if (!parsed.targetToken) {
        ctx.ui.notify("Usage: /scc-deploy <preset|1..6> [prompt] [--mode chain|parallel]", "warning");
        return;
      }

      const objective = parsed.prompt.trim() || (await ctx.ui.input("Deploy objective", "Describe work to launch", { timeout: 30_000 }))?.trim() || "";
      if (!objective) {
        ctx.ui.notify("Deploy canceled. Objective required.", "warning");
        return;
      }

      const targetBranch = (await ctx.ui.input("Target branch", "Enter target branch for this deploy", { timeout: 30_000 }))?.trim();
      if (!targetBranch) {
        ctx.ui.notify("Deploy canceled. Target branch required.", "warning");
        return;
      }

      if (parsed.targetType === "slot") {
        const slotId = parsed.targetToken as SlotId;
        const slot = registry.slots[slotId];
        let role = slot.assignment;
        if (!role || slot.state === "unresolved") {
          role = await launchController.pickAssignmentForSlot(ctx, slotId, "Pick Role");
          if (!role) {
            ctx.ui.notify(`Deploy canceled for ${slotId}. No Role selected.`, "info");
            return;
          }
          const result = await launchController.setSlotAssignment(ctx, slotId, role, { sourceLabel: "role picker", silent: true });
          if (result !== "assigned") return;
        }

        const reviewLines = buildDeployReviewLines({
          title: "Deploy review",
          mode: parsed.mode,
          targetBranch,
          slotId,
        });
        ctx.ui.setWidget(DEPLOY_REVIEW_WIDGET_KEY, reviewLines, { placement: "belowEditor" });
        const confirm = await ctx.ui.select("Deploy now?", ["Deploy", "Cancel"], { timeout: 30_000 });
        if (confirm !== "Deploy") {
          ctx.ui.setWidget(DEPLOY_REVIEW_WIDGET_KEY, undefined, { placement: "belowEditor" });
          ctx.ui.notify(`Deploy canceled for ${slotId}.`, "info");
          return;
        }

        await launchController.launchSlotById(
          ctx,
          slotId,
          [
            `Target branch: ${targetBranch}`,
            `Objective: ${objective}`,
            `Mode: ${parsed.mode}`,
            `Slot: ${slotId}`,
          ].join("\n"),
        );
        ctx.ui.setWidget(DEPLOY_REVIEW_WIDGET_KEY, undefined, { placement: "belowEditor" });
        return;
      }

      const presets = discoverTeamPresets(ctx.cwd);
      if (presets.length === 0) {
        ctx.ui.notify(missingPresetsMessage(ctx.cwd), "warning");
        return;
      }

      const preset = await resolvePresetSelection(ctx, presets, parsed.targetToken);
      if (!preset) {
        ctx.ui.notify(`Preset not found: ${parsed.targetToken}`, "warning");
        return;
      }

      const mode = parsed.explicitMode ? parsed.mode : "chain";
      activePreset = { name: preset.name, mode };
      renderGrid(ctx);

      const reviewLines = buildDeployReviewLines({
        title: "Deploy review",
        mode,
        targetBranch,
        preset,
      });
      ctx.ui.setWidget(DEPLOY_REVIEW_WIDGET_KEY, reviewLines, { placement: "belowEditor" });

      const agents = new Map(launchController.getAvailableAgents(ctx.cwd).map((agent) => [agent.runtimeName, agent]));
      if (mode === "parallel") {
        ctx.ui.setWidget(PARALLEL_PLAN_WIDGET_KEY, buildParallelPlanLines(preset, agents), { placement: "belowEditor" });
      }

      const confirm = await ctx.ui.select("Deploy now?", ["Deploy", "Cancel"], { timeout: 30_000 });
      if (confirm !== "Deploy") {
        ctx.ui.setWidget(DEPLOY_REVIEW_WIDGET_KEY, undefined, { placement: "belowEditor" });
        ctx.ui.setWidget(PARALLEL_PLAN_WIDGET_KEY, undefined, { placement: "belowEditor" });
        ctx.ui.notify(`Deploy canceled for ${presetPickerLabel(preset)}.`, "info");
        return;
      }

      if (mode === "parallel") {
        await applyPresetPlan(ctx, preset, `deploy:${preset.name}`);
      }

      activePreset = { name: preset.name, mode };
      renderGrid(ctx);

      if (mode === "parallel" && preset.waves.length > 0) {
        const wave = preset.waves[0];
        for (const step of wave.steps) {
          await launchController.launchSlotById(
            ctx,
            step.slotId,
            buildParallelStepPrompt({
              preset,
              objective,
              targetBranch,
              waveId: wave.id,
              waveTitle: wave.title,
              slotId: step.slotId,
              role: step.agent,
              notes: step.notes,
            }),
          );
        }
      } else if (preset.steps.length > 0) {
        const chainBatches = buildChainLaunchBatches({ preset, objective, targetBranch });
        for (let pageIndex = 0; pageIndex < chainBatches.length; pageIndex += 1) {
          const page = chainBatches[pageIndex];

          for (const entry of page) {
            const result = await launchController.setSlotAssignment(ctx, entry.slotId, entry.step.agent, {
              sourceLabel: `chain:${preset.name}`,
              silent: true,
            });
            if (result !== "assigned") {
              ctx.ui.notify(`Chain page skipped for ${entry.slotId}. Role unresolved.`, "warning");
              continue;
            }
          }

          const launchResults = await Promise.all(
            page.map((entry) =>
              launchController.launchSlotById(ctx, entry.slotId, entry.prompt, { waitForCompletion: true }),
            ),
          );

          if (launchResults.length === 0) break;

          if (pageIndex < chainBatches.length - 1) {
            const nextPageNumber = pageIndex + 2;
            const decision = await ctx.ui.select(
              `Continue chain for ${preset.name}?`,
              ["Continue", "Stop"],
              { timeout: 30_000 },
            );

            for (const entry of page) {
              await launchController.clearSlotAssignment(ctx, entry.slotId, {
                sourceLabel: `chain:${preset.name} page ${pageIndex + 1} clear`,
                silent: true,
              });
            }

            if (decision !== "Continue") {
              ctx.ui.notify(`Chain paused after page ${pageIndex + 1}.`, "info");
              break;
            }

            ctx.ui.notify(`Chain continuing to page ${nextPageNumber}.`, "info");
          }
        }
      } else {
        for (const slotId of SLOT_IDS) {
          const assignment = registry.slots[slotId].assignment;
          if (!assignment) continue;
          await launchController.launchSlotById(
            ctx,
            slotId,
            [
              `Target branch: ${targetBranch}`,
              `Objective: ${objective}`,
              `Mode: ${mode}`,
              `Slot: ${slotId}`,
            ].join("\n"),
          );
        }
      }

      ctx.ui.setWidget(DEPLOY_REVIEW_WIDGET_KEY, undefined, { placement: "belowEditor" });
      ctx.ui.setWidget(PARALLEL_PLAN_WIDGET_KEY, undefined, { placement: "belowEditor" });
    },
  });
}
