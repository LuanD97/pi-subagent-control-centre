import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
  discoverAgents,
  formatAgentPickerLabel,
  hasBuiltinAgentPack,
  resolveAssignment,
  sortAgentsForPicker,
  type AgentDefinition,
} from "./agents.ts";
import {
  detectMutatingTools,
  normalizeModelList,
  resolveLaunchModel,
  type AssignmentScope,
  type ModelPolicyConfig,
} from "./policies.ts";
import { normalizeSlotToken, type SlotId, type SlotRegistry, type SlotRegistryAction } from "./state.ts";

const INTERRUPT_TIMEOUT_MS = 10_000;

interface ManagedRun {
  slotId: SlotId;
  runId: string;
  assignment: string;
  startedAt: number;
  child: ChildProcessWithoutNullStreams;
  agent: AgentDefinition;
  interruptRequested: boolean;
  interruptTimedOut: boolean;
  toolCounters: {
    started: number;
    completed: number;
    blocked: number;
  };
  done: Promise<number | null>;
  resolveDone: (code: number | null) => void;
}

export type AssignmentUpdateResult = "assigned" | "cleared" | "unresolved" | "canceled" | "interrupt_timeout";

type ApplyAction = (ctx: ExtensionContext, action: SlotRegistryAction) => void;
type GetRegistry = () => SlotRegistry;

function formatRelativePrefix(startedAt: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  if (seconds < 60) return `+${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `+${minutes}m`;
  return `+${Math.floor(minutes / 60)}h`;
}

function firstLine(text: string): string {
  return text.split("\n", 1)[0] ?? text;
}

function extractAssistantText(message: any): string | null {
  const content = Array.isArray(message?.content) ? message.content : [];
  for (const part of content) {
    if (part?.type === "text" && typeof part.text === "string" && part.text.trim().length > 0) {
      return firstLine(part.text.trim());
    }
  }
  return null;
}

function getPiInvocation(args: string[]): { command: string; args: string[] } {
  const currentScript = process.argv[1];
  const isBunVirtualScript = currentScript?.startsWith("/$bunfs/root/");
  if (currentScript && !isBunVirtualScript && fs.existsSync(currentScript)) {
    return { command: process.execPath, args: [currentScript, ...args] };
  }

  const execName = path.basename(process.execPath).toLowerCase();
  const isGenericRuntime = /^(node|bun)(\.exe)?$/.test(execName);
  if (!isGenericRuntime) {
    return { command: process.execPath, args };
  }

  return { command: "pi", args };
}

function writeTempSystemPrompt(runId: string, content: string): { filePath: string; tempDir: string } {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "scc-launch-"));
  const filePath = path.join(tempDir, `${runId}.md`);
  fs.writeFileSync(filePath, content, { encoding: "utf8", mode: 0o600 });
  return { filePath, tempDir };
}

function safeCleanupTemp(tempDir: string | null, filePath: string | null): void {
  if (filePath) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
  }
  if (tempDir) {
    try {
      fs.rmdirSync(tempDir);
    } catch {
      // ignore
    }
  }
}

function detectPromptConflict(basePrompt: string, launchPrompt: string): boolean {
  const base = basePrompt.trim().toLowerCase();
  const launch = launchPrompt.trim().toLowerCase();
  if (!base || !launch) return false;
  if (base === launch) return false;
  if (base.includes(launch) || launch.includes(base)) return false;
  return true;
}

function tokenizeCommandArgs(rawArgs: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let escape = false;

  for (const char of rawArgs.trim()) {
    if (escape) {
      current += char;
      escape = false;
      continue;
    }

    if (char === "\\") {
      escape = true;
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }

    if (/\s/u.test(char)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
      continue;
    }

    current += char;
  }

  if (current) tokens.push(current);
  return tokens;
}

export type DeployMode = "chain" | "parallel";

export interface ParsedDeployArgs {
  mode: DeployMode;
  targetToken: string | null;
  targetType: "slot" | "preset" | null;
  prompt: string;
  explicitMode: boolean;
}

export function parseDeployArgs(args: string): ParsedDeployArgs {
  const tokens = tokenizeCommandArgs(args);
  let mode: DeployMode = "chain";
  let explicitMode = false;
  const filtered: string[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];

    if (token === "--mode") {
      const next = tokens[index + 1];
      if (next === "chain" || next === "parallel") {
        mode = next;
        explicitMode = true;
        index += 1;
        continue;
      }
    }

    if (token.startsWith("--mode=")) {
      const next = token.slice("--mode=".length);
      if (next === "chain" || next === "parallel") {
        mode = next;
        explicitMode = true;
        continue;
      }
    }

    filtered.push(token);
  }

  if (filtered[0] === "chain" || filtered[0] === "parallel") {
    mode = filtered[0];
    explicitMode = true;
    filtered.shift();
  }

  const targetToken = filtered.shift() ?? null;
  if (!targetToken) {
    return { mode, targetToken: null, targetType: null, prompt: "", explicitMode };
  }

  const slotId = normalizeSlotToken(targetToken);
  return {
    mode,
    targetToken: slotId ?? targetToken,
    targetType: slotId ? "slot" : "preset",
    prompt: filtered.join(" ").trim(),
    explicitMode,
  };
}

function parseLaunchArgs(args: string): { slotId: SlotId | null; prompt: string } {
  const trimmed = args.trim();
  if (!trimmed) return { slotId: null, prompt: "" };

  const [slotToken, ...rest] = tokenizeCommandArgs(trimmed);
  const slotId = normalizeSlotToken(slotToken);
  if (!slotId) return { slotId: null, prompt: rest.join(" ").trim() };

  return {
    slotId,
    prompt: rest.join(" ").trim(),
  };
}

function parseAssignArgs(args: string): { slotId: SlotId | null; assignment: string } {
  const trimmed = args.trim();
  if (!trimmed) return { slotId: null, assignment: "" };

  const [slotToken, ...rest] = trimmed.split(" ");
  const slotId = normalizeSlotToken(slotToken);
  if (!slotId) return { slotId: null, assignment: rest.join(" ").trim() };

  return {
    slotId,
    assignment: rest.join(" ").trim(),
  };
}

function validateForkSourceSession(sessionFile: string): { ok: true } | { ok: false; reason: string } {
  if (!fs.existsSync(sessionFile)) {
    return { ok: false, reason: `Session file not found: ${sessionFile}` };
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(sessionFile);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: `Cannot stat session file: ${message}` };
  }

  if (!stat.isFile()) {
    return { ok: false, reason: `Not regular file: ${sessionFile}` };
  }

  if (stat.size === 0) {
    return { ok: false, reason: `Session file empty: ${sessionFile}` };
  }

  let content: string;
  try {
    content = fs.readFileSync(sessionFile, "utf8");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: `Cannot read session file: ${message}` };
  }

  const firstLine = content
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (!firstLine) {
    return { ok: false, reason: `Session file has no JSONL entries: ${sessionFile}` };
  }

  try {
    JSON.parse(firstLine);
  } catch {
    return { ok: false, reason: `Session file first entry is not valid JSON: ${sessionFile}` };
  }

  return { ok: true };
}

export class LaunchController {
  private runs = new Map<SlotId, ManagedRun>();
  private assignmentScope: AssignmentScope = "both";
  private modelPolicy: ModelPolicyConfig | null = null;
  private acknowledgedMutatingRiskSlots = new Set<SlotId>();
  private readonly getRegistry: GetRegistry;
  private readonly applyAction: ApplyAction;

  constructor(getRegistry: GetRegistry, applyAction: ApplyAction) {
    this.getRegistry = getRegistry;
    this.applyAction = applyAction;
  }

  setAssignmentScope(scope: AssignmentScope): void {
    this.assignmentScope = scope;
  }

  getAssignmentScope(): AssignmentScope {
    return this.assignmentScope;
  }

  private discoverAgentsInScope(cwd: string): AgentDefinition[] {
    return discoverAgents(cwd, { scope: this.assignmentScope, preferProject: true });
  }

  getAvailableAgents(cwd: string): AgentDefinition[] {
    return sortAgentsForPicker(this.discoverAgentsInScope(cwd));
  }

  async pickAssignmentForSlot(ctx: ExtensionContext, slotId: SlotId, title = "Select Role"): Promise<string | null> {
    const agents = this.getAvailableAgents(ctx.cwd);
    if (agents.length === 0) {
      const builtinHint = hasBuiltinAgentPack()
        ? ""
        : " Upstream builtin roles unavailable; install pi-subagents to load planner/worker/reviewer/... definitions.";
      ctx.ui.notify(`No Roles found in scope: ${this.assignmentScope}.${builtinHint}`, "warning");
      return null;
    }

    const options = agents.map((agent) => formatAgentPickerLabel(agent));
    const selected = await ctx.ui.select(`${title} (${slotId})`, options, { timeout: 30_000 });
    if (!selected) return null;

    const index = options.indexOf(selected);
    if (index < 0) return null;
    return agents[index].runtimeName;
  }

  async assignSlot(ctx: ExtensionContext, rawArgs: string): Promise<void> {
    const { slotId, assignment } = parseAssignArgs(rawArgs);

    if (!slotId || !assignment) {
      ctx.ui.notify("Usage: /scc-assign <1..6> <assignment>", "warning");
      return;
    }

    await this.setSlotAssignment(ctx, slotId, assignment, { sourceLabel: "manual assignment" });
  }

  async setSlotAssignment(
    ctx: ExtensionContext,
    slotId: SlotId,
    assignment: string,
    options?: { sourceLabel?: string; silent?: boolean },
  ): Promise<AssignmentUpdateResult> {
    const readiness = await this.prepareAssignmentChangeOnBusySlot(ctx, slotId, options);
    if (readiness !== "ok") return readiness;

    const agents = this.discoverAgentsInScope(ctx.cwd);
    const resolved = resolveAssignment(assignment, agents);

    if (!resolved) {
      this.applyAction(ctx, {
        type: "set_unresolved",
        slotId,
        assignment,
      });
      if (!options?.silent) {
        const source = options?.sourceLabel ? ` (${options.sourceLabel})` : "";
        ctx.ui.notify(`Role unresolved for ${slotId}${source}: ${assignment}`, "warning");
      }
      return "unresolved";
    }

    this.applyAction(ctx, {
      type: "assign_slot",
      slotId,
      assignment: resolved.runtimeName,
    });

    if (!options?.silent) {
      const source = options?.sourceLabel ? ` (${options.sourceLabel})` : "";
      ctx.ui.notify(`Assigned ${slotId} -> ${resolved.runtimeName}${source}`, "info");
    }

    return "assigned";
  }

  async clearSlotAssignment(
    ctx: ExtensionContext,
    slotId: SlotId,
    options?: { sourceLabel?: string; silent?: boolean },
  ): Promise<AssignmentUpdateResult> {
    const readiness = await this.prepareAssignmentChangeOnBusySlot(ctx, slotId, options);
    if (readiness !== "ok") return readiness;

    this.applyAction(ctx, {
      type: "clear_slot",
      slotId,
    });

    if (!options?.silent) {
      const source = options?.sourceLabel ? ` (${options.sourceLabel})` : "";
      ctx.ui.notify(`Cleared Role on ${slotId}${source}`, "info");
    }

    return "cleared";
  }

  private async prepareAssignmentChangeOnBusySlot(
    ctx: ExtensionContext,
    slotId: SlotId,
    options?: { sourceLabel?: string; silent?: boolean },
  ): Promise<"ok" | "canceled" | "interrupt_timeout"> {
    const existingRun = this.runs.get(slotId);
    if (!existingRun) return "ok";

    const decision = await ctx.ui.select(
      `Slot ${slotId} is Running (assignment change)`,
      ["Override", "Wait"],
      { timeout: 20_000 },
    );

    if (decision !== "Override") {
      this.applyAction(ctx, {
        type: "run_event_line",
        slotId,
        runId: existingRun.runId,
        line: `${formatRelativePrefix(existingRun.startedAt)} [system] assignment change canceled (Wait)`,
      });
      if (!options?.silent) ctx.ui.notify(`Role unchanged for ${slotId} (Wait).`, "info");
      return "canceled";
    }

    const interrupted = await this.interruptRun(ctx, existingRun);
    if (!interrupted) {
      if (!options?.silent) {
        ctx.ui.notify(`Interrupt timeout on ${slotId}. Kept old Role.`, "warning");
      }
      return "interrupt_timeout";
    }

    return "ok";
  }

  private async ensureModelPolicy(ctx: ExtensionContext): Promise<ModelPolicyConfig | null> {
    if (this.modelPolicy) return this.modelPolicy;

    const allowlistInput =
      (await ctx.ui.input(
        "Allowed models for this session",
        "Comma-separated model names (required before first Run)",
        { timeout: 60_000 },
      )) ?? "";

    const allowlist = normalizeModelList(allowlistInput);
    if (allowlist.length === 0) {
      ctx.ui.notify("No model allowlist provided. Runs blocked until configured.", "warning");
      return null;
    }

    const fallbackInput =
      (await ctx.ui.input(
        "Fallback model for this session",
        "Must be one model from allowlist",
        { timeout: 60_000 },
      )) ?? "";

    const fallbackModel = fallbackInput.trim();
    if (!fallbackModel) {
      ctx.ui.notify("No fallback model provided. Runs blocked until configured.", "warning");
      return null;
    }

    if (!allowlist.includes(fallbackModel)) {
      ctx.ui.notify(`Fallback model must exist in allowlist: ${fallbackModel}`, "warning");
      return null;
    }

    this.modelPolicy = { allowlist, fallbackModel };
    ctx.ui.notify(`Model policy set. allowlist:${allowlist.length} fallback:${fallbackModel}`, "info");
    return this.modelPolicy;
  }

  private async confirmMutatingRiskIfNeeded(
    ctx: ExtensionContext,
    slotId: SlotId,
    agent: AgentDefinition,
  ): Promise<boolean> {
    if (this.acknowledgedMutatingRiskSlots.has(slotId)) return true;

    const mutatingTools = detectMutatingTools(agent.tools);
    if (mutatingTools.length === 0) return true;

    const approved = await ctx.ui.confirm(
      "Mutating tool warning",
      [
        `Slot: ${slotId}`,
        `Role: ${agent.runtimeName}`,
        `Mutating-capable tools: ${mutatingTools.join(", ")}`,
        "This Slot Run may change files/state.",
        "Proceed?",
      ].join("\n"),
    );

    if (!approved) {
      ctx.ui.notify(`Launch canceled for ${slotId}.`, "info");
      return false;
    }

    this.acknowledgedMutatingRiskSlots.add(slotId);
    return true;
  }

  async launchSlot(ctx: ExtensionContext, rawArgs: string): Promise<void> {
    const { slotId, prompt } = parseLaunchArgs(rawArgs);
    if (!slotId) {
      ctx.ui.notify("Usage: /scc-launch <1..6> [launch prompt]", "warning");
      return;
    }

    await this.launchSlotById(ctx, slotId, prompt);
  }

  async launchSlotById(
    ctx: ExtensionContext,
    slotId: SlotId,
    prompt = "",
    options?: { waitForCompletion?: boolean },
  ): Promise<void> {
    const registry = this.getRegistry();
    const slot = registry.slots[slotId];

    if (!slot.assignment) {
      ctx.ui.notify(`Slot ${slotId} has no Role. Use /scc-role-pick first.`, "warning");
      return;
    }

    if (slot.state === "unresolved") {
      ctx.ui.notify(`Slot ${slotId} is UNRESOLVED. Select substitute Role before launch.`, "warning");
      return;
    }

    let launchPrompt = prompt;
    if (!launchPrompt) {
      launchPrompt =
        (await ctx.ui.input(`Launch prompt for ${slotId}`, "Describe Run task (optional)", {
          timeout: 30_000,
        })) ?? "";
    }

    const existingRun = this.runs.get(slotId);
    if (existingRun) {
      const decision = await ctx.ui.select(`Slot ${slotId} is Running`, ["Override", "Wait"], {
        timeout: 20_000,
      });

      if (decision !== "Override") {
        this.applyAction(ctx, {
          type: "run_event_line",
          slotId,
          runId: existingRun.runId,
          line: `${formatRelativePrefix(existingRun.startedAt)} [system] launch canceled (Wait)`,
        });
        ctx.ui.notify(`Launch canceled for ${slotId} (Wait).`, "info");
        return;
      }

      const interrupted = await this.interruptRun(ctx, existingRun);
      if (!interrupted) {
        ctx.ui.notify(
          `Interrupt timeout on ${slotId}. Kept state interrupt_timeout. Replacement Run not started.`,
          "warning",
        );
        return;
      }
    }

    await this.startRun(ctx, slotId, slot.assignment, launchPrompt);

    if (options?.waitForCompletion) {
      const activeRun = this.runs.get(slotId);
      if (activeRun) {
        await activeRun.done;
      }
    }
  }

  dispose(): void {
    for (const run of this.runs.values()) {
      run.child.kill("SIGTERM");
    }
    this.runs.clear();
  }

  private async interruptRun(ctx: ExtensionContext, run: ManagedRun): Promise<boolean> {
    run.interruptRequested = true;
    this.applyAction(ctx, {
      type: "run_state",
      slotId: run.slotId,
      runId: run.runId,
      state: "interrupting",
    });

    run.child.kill("SIGTERM");

    const exited = await Promise.race([
      run.done.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), INTERRUPT_TIMEOUT_MS)),
    ]);

    if (!exited) {
      run.interruptTimedOut = true;
      this.applyAction(ctx, {
        type: "run_state",
        slotId: run.slotId,
        runId: run.runId,
        state: "interrupt_timeout",
      });
      this.applyAction(ctx, {
        type: "run_event_line",
        slotId: run.slotId,
        runId: run.runId,
        line: `${formatRelativePrefix(run.startedAt)} [state] interrupt timeout`,
      });
      return false;
    }

    return true;
  }

  private async startRun(
    ctx: ExtensionContext,
    slotId: SlotId,
    assignment: string,
    launchPrompt: string,
  ): Promise<void> {
    const agents = this.discoverAgentsInScope(ctx.cwd);
    const agent = resolveAssignment(assignment, agents);

    if (!agent) {
      this.applyAction(ctx, {
        type: "set_unresolved",
        slotId,
        assignment,
      });
      ctx.ui.notify(`Cannot launch. Role unresolved: ${assignment}`, "error");
      return;
    }

    const modelPolicy = await this.ensureModelPolicy(ctx);
    if (!modelPolicy) return;

    const modelResolution = resolveLaunchModel(agent.model, modelPolicy);
    if (!modelResolution.ok || !modelResolution.chosenModel) {
      ctx.ui.notify(modelResolution.reason ?? "Model policy unresolved. Launch blocked.", "warning");
      return;
    }

    const chosenModel = modelResolution.chosenModel;
    if (modelResolution.remappedFrom) {
      ctx.ui.notify(
        `Model remap for ${slotId}: ${modelResolution.remappedFrom} -> ${chosenModel}`,
        "warning",
      );
    }

    const mutatingRiskApproved = await this.confirmMutatingRiskIfNeeded(ctx, slotId, agent);
    if (!mutatingRiskApproved) return;

    const promptConflict = detectPromptConflict(agent.basePrompt, launchPrompt);
    if (promptConflict) {
      const approved = await ctx.ui.confirm(
        "Prompt override warning",
        [
          `Slot: ${slotId}`,
          `Role: ${agent.runtimeName}`,
          "Launch prompt appears to override Role base prompt.",
          "Orchestrator launch prompt will win for this Run.",
          "Continue?",
        ].join("\n"),
      );

      if (!approved) {
        ctx.ui.notify(`Launch canceled for ${slotId}.`, "info");
        return;
      }
    }

    const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const startedAt = Date.now();
    const sessionFile = (ctx.sessionManager as { getSessionFile?: () => string | null }).getSessionFile?.();

    let forkSource: string | null = null;
    let forkUnavailableReason: string | null = null;

    if (sessionFile) {
      const validation = validateForkSourceSession(sessionFile);
      if (validation.ok) {
        forkSource = sessionFile;
      } else {
        forkUnavailableReason = validation.reason;
      }
    }

    if (sessionFile && !forkSource) {
      const proceedWithoutFork = await ctx.ui.confirm(
        "Fork context unavailable",
        [
          `Slot: ${slotId}`,
          `Role: ${agent.runtimeName}`,
          forkUnavailableReason ?? "Unknown fork validation failure.",
          "Launch without forked context?",
        ].join("\n"),
      );

      if (!proceedWithoutFork) {
        ctx.ui.notify(`Launch canceled for ${slotId} (fork context required).`, "warning");
        return;
      }
    }

    this.applyAction(ctx, {
      type: "run_started",
      slotId,
      runId,
      assignment: agent.runtimeName,
      promptOverridden: promptConflict,
      timestamp: startedAt,
    });

    const contextLine = forkSource
      ? `${formatRelativePrefix(startedAt)} [system] context: fork source:${path.basename(forkSource)}`
      : sessionFile
        ? `${formatRelativePrefix(startedAt)} [system] context: no-fork (${forkUnavailableReason ?? "unavailable"})`
        : `${formatRelativePrefix(startedAt)} [system] context: no-fork (no session file)`;

    this.applyAction(ctx, {
      type: "run_event_line",
      slotId,
      runId,
      line: contextLine,
      timestamp: startedAt,
    });

    if (promptConflict) {
      this.applyAction(ctx, {
        type: "run_event_line",
        slotId,
        runId,
        line: `${formatRelativePrefix(startedAt)} [system] prompt override confirmed`,
      });
    }

    if (modelResolution.remappedFrom) {
      this.applyAction(ctx, {
        type: "run_event_line",
        slotId,
        runId,
        line: `${formatRelativePrefix(startedAt)} [system] model remap ${modelResolution.remappedFrom} -> ${chosenModel}`,
      });
    } else {
      this.applyAction(ctx, {
        type: "run_event_line",
        slotId,
        runId,
        line: `${formatRelativePrefix(startedAt)} [system] model ${chosenModel}`,
      });
    }

    const cliArgs = ["--mode", "json", "-p"];
    if (forkSource) {
      cliArgs.push("--fork", forkSource);
    } else {
      cliArgs.push("--no-session");
    }

    cliArgs.push("--model", chosenModel);
    if (agent.tools && agent.tools.length > 0) cliArgs.push("--tools", agent.tools.join(","));

    let tempDir: string | null = null;
    let tempPromptPath: string | null = null;

    if (agent.basePrompt) {
      const temp = writeTempSystemPrompt(runId, agent.basePrompt);
      tempDir = temp.tempDir;
      tempPromptPath = temp.filePath;
      cliArgs.push("--append-system-prompt", tempPromptPath);
    }

    const composedPrompt = [
      `Run ID: ${runId}`,
      `Slot ID: ${slotId}`,
      `Role: ${agent.runtimeName}`,
      `Launch prompt: ${launchPrompt || "(none)"}`,
      "Execute Role task now.",
    ].join("\n");

    cliArgs.push(composedPrompt);

    const invocation = getPiInvocation(cliArgs);
    const child = spawn(invocation.command, invocation.args, {
      cwd: ctx.cwd,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let resolveDone: (code: number | null) => void = () => undefined;
    const done = new Promise<number | null>((resolve) => {
      resolveDone = resolve;
    });

    const managed: ManagedRun = {
      slotId,
      runId,
      assignment: agent.runtimeName,
      startedAt,
      child,
      agent,
      interruptRequested: false,
      interruptTimedOut: false,
      toolCounters: { started: 0, completed: 0, blocked: 0 },
      done,
      resolveDone,
    };

    this.runs.set(slotId, managed);

    let stdoutBuffer = "";
    let stderrBuffer = "";

    const applyToolCounters = () => {
      this.applyAction(ctx, {
        type: "run_tools",
        slotId,
        runId,
        toolsStarted: managed.toolCounters.started,
        toolsCompleted: managed.toolCounters.completed,
        blockedToolCalls: managed.toolCounters.blocked,
      });
    };

    const onLine = (line: string): void => {
      if (!line.trim()) return;
      let event: any;
      try {
        event = JSON.parse(line);
      } catch {
        return;
      }

      if (!this.runs.has(slotId) || this.runs.get(slotId)?.runId !== runId) return;

      if (event.type === "tool_execution_start" && typeof event.toolName === "string") {
        managed.toolCounters.started += 1;
        applyToolCounters();
        this.applyAction(ctx, {
          type: "run_event_line",
          slotId,
          runId,
          line: `${formatRelativePrefix(startedAt)} [tool:${event.toolName}] started`,
        });
        return;
      }

      if (event.type === "tool_execution_end" && typeof event.toolName === "string") {
        managed.toolCounters.completed += 1;
        if (event.isError) managed.toolCounters.blocked += 1;
        applyToolCounters();
        const status = event.isError ? "error" : "done";
        this.applyAction(ctx, {
          type: "run_event_line",
          slotId,
          runId,
          line: `${formatRelativePrefix(startedAt)} [tool:${event.toolName}] ${status}`,
        });
        return;
      }

      if (event.type === "message_end" && event.message?.role === "assistant") {
        const text = extractAssistantText(event.message);
        if (!text) return;
        this.applyAction(ctx, {
          type: "run_event_line",
          slotId,
          runId,
          line: `${formatRelativePrefix(startedAt)} [assistant] ${text}`,
        });
        return;
      }

      if (event.type === "message_end" && event.message?.role === "toolResult") {
        const toolName = event.message.toolName;
        if (typeof toolName === "string") {
          this.applyAction(ctx, {
            type: "run_event_line",
            slotId,
            runId,
            line: `${formatRelativePrefix(startedAt)} [tool:${toolName}] result`,
          });
        }
      }
    };

    child.stdout.on("data", (chunk) => {
      stdoutBuffer += chunk.toString();
      const lines = stdoutBuffer.split("\n");
      stdoutBuffer = lines.pop() ?? "";
      for (const line of lines) onLine(line);
    });

    child.stderr.on("data", (chunk) => {
      stderrBuffer += chunk.toString();
    });

    child.on("close", (code) => {
      if (stdoutBuffer.trim()) onLine(stdoutBuffer);

      managed.resolveDone(code ?? null);
      safeCleanupTemp(tempDir, tempPromptPath);

      if (!this.runs.has(slotId) || this.runs.get(slotId)?.runId !== runId) return;
      this.runs.delete(slotId);

      const finishedAt = Date.now();
      if (code === 0) {
        this.applyAction(ctx, {
          type: "run_state",
          slotId,
          runId,
          state: "finished",
          timestamp: finishedAt,
        });
        this.applyAction(ctx, {
          type: "run_event_line",
          slotId,
          runId,
          line: `${formatRelativePrefix(startedAt, finishedAt)} [state] finished`,
          timestamp: finishedAt,
        });
      } else {
        const interrupted = managed.interruptRequested;
        const errorMsg = interrupted ? "interrupted" : firstLine(stderrBuffer || "run failed");
        this.applyAction(ctx, {
          type: "run_state",
          slotId,
          runId,
          state: "failed",
          error: errorMsg,
          timestamp: finishedAt,
        });
        this.applyAction(ctx, {
          type: "run_event_line",
          slotId,
          runId,
          line: `${formatRelativePrefix(startedAt, finishedAt)} [state] failed ${errorMsg}`,
          timestamp: finishedAt,
        });
        ctx.ui.notify(`Run failed on ${slotId}: ${errorMsg}`, "error");
      }
    });

    child.on("error", (error) => {
      safeCleanupTemp(tempDir, tempPromptPath);
      this.runs.delete(slotId);
      managed.resolveDone(1);
      this.applyAction(ctx, {
        type: "run_state",
        slotId,
        runId,
        state: "failed",
        error: error.message,
      });
      this.applyAction(ctx, {
        type: "run_event_line",
        slotId,
        runId,
        line: `${formatRelativePrefix(startedAt)} [state] failed ${error.message}`,
      });
      ctx.ui.notify(`Run failed on ${slotId}: ${error.message}`, "error");
    });

    ctx.ui.notify(`Launched ${agent.runtimeName} on ${slotId} (${runId}).`, "info");
  }
}
